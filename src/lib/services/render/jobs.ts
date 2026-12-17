import { createHash, randomUUID } from "node:crypto";
import { Prisma, type PrismaClient, type RenderJob } from "@prisma/client";
import { withBusinessState } from "../onboarding/business-state";
import { briefSchema } from "../storyboard/schema";
import { loadContext, contextHash } from "../storyboard/context";
import { StoryboardError, validateStoryboard } from "../storyboard/validate";
import { storedKeyForRender } from "../media/storage";
import { assetSnapshotSchema, LEASE_MS, MAX_ATTEMPTS, renderOptionsSchema, type RenderOptions } from "./types";

export async function renderSnapshot(tx: Prisma.TransactionClient, userId: string, projectId: string, revision: number, business: Parameters<typeof loadContext>[2], options: RenderOptions) {
  const project = await tx.videoProject.findFirst({ where: { id: projectId, userId } });
  if (!project) throw new StoryboardError("Storyboard not found.", 404);
  if (project.revision !== revision) throw new StoryboardError("Storyboard changed. Reload and render the saved revision.", 409);
  const context = await loadContext(tx, userId, business, briefSchema.parse(JSON.parse(project.briefJson)));
  if (contextHash(context) !== project.contextHash) throw new StoryboardError("Source details changed. Generate a new storyboard before rendering.", 409);
  const plan = validateStoryboard(JSON.parse(project.storyboardJson), context);
  const records = await tx.mediaAsset.findMany({ where: { userId, id: { in: context.assets.map(asset => asset.id) } } });
  const assets = assetSnapshotSchema.parse(context.assets.map(asset => {
    const record = records.find(record => record.id === asset.id)!;
    return { id: asset.id, storageKey: record.storageKey, contentHash: record.contentHash,
      captionTrackUrl: options.includeCaptions ? record.captionTrackUrl : null,
      captions: options.includeCaptions ? record.captions : null,
      width: asset.width, height: asset.height, durationMs: asset.durationMs, mediaType: asset.mediaType, hasAudio: asset.hasAudio };
  }));
  if (options.includeCaptions && !plan.scenes.some(scene => assets.some(asset => asset.id === scene.assetId && asset.mediaType === "video" && asset.captionTrackUrl))) throw new StoryboardError("Save and review captions on a video used in the storyboard before enabling captions.");
  return { project, plan, context, assets };
}

export async function enqueueRender(db: PrismaClient, userId: string, projectId: string, revision: number, rawOptions: RenderOptions) {
  const options = renderOptionsSchema.parse(rawOptions);
  return withBusinessState(db, userId, async (tx, state) => {
    const snapshot = await renderSnapshot(tx, userId, projectId, revision, state.business, options);
    const idempotencyKey = createHash("sha256").update(JSON.stringify({ userId, projectId, revision, options, contextHash: snapshot.project.contextHash, assets: snapshot.assets })).digest("hex");
    const existing = await tx.renderJob.findUnique({ where: { idempotencyKey } });
    if (existing) return existing;
    if (await tx.renderJob.count({ where: { userId, status: { in: ["queued", "running"] } } }) >= 3) throw new StoryboardError("You already have three active renders. Wait for one to finish.", 429);
    return tx.renderJob.create({ data: { userId, projectId, projectRevision: revision, idempotencyKey, availableAt: new Date(),
      planJson: JSON.stringify(snapshot.plan), contextJson: JSON.stringify(snapshot.context), contextHash: snapshot.project.contextHash,
      assetsJson: JSON.stringify(snapshot.assets), optionsJson: JSON.stringify(options), maxAttempts: MAX_ATTEMPTS } });
  });
}

export async function controlRender(db: PrismaClient, userId: string, id: string, action: "cancel" | "retry") {
  return withBusinessState(db, userId, async (tx, state) => {
    const job = await tx.renderJob.findFirst({ where: { id, userId } });
    if (!job) throw new StoryboardError("Render job not found.", 404);
    if (action === "cancel") {
      if (job.status === "queued") return tx.renderJob.update({ where: { id }, data: { status: "cancelled", stage: "Cancelled", cancelRequested: true, completedAt: new Date() } });
      if (job.status === "running") return tx.renderJob.update({ where: { id }, data: { cancelRequested: true, stage: "Cancelling" } });
      return job;
    }
    if (!["failed", "cancelled"].includes(job.status) && !(job.status === "succeeded" && !job.outputAssetId)) throw new StoryboardError("Only failed, cancelled or deleted-output jobs can be retried.", 409);
    if (!job.projectId) throw new StoryboardError("The source storyboard was deleted. Create a new storyboard.", 409);
    const snapshot = await renderSnapshot(tx, userId, job.projectId, job.projectRevision, state.business, renderOptionsSchema.parse(JSON.parse(job.optionsJson)));
    if (JSON.stringify(snapshot.assets) !== job.assetsJson || snapshot.project.contextHash !== job.contextHash) throw new StoryboardError("Source files changed. Submit a fresh render.", 409);
    if (await tx.renderJob.count({ where: { userId, status: { in: ["queued", "running"] } } }) >= 3) throw new StoryboardError("Wait for an active render to finish before retrying.", 429);
    return tx.renderJob.update({ where: { id }, data: { status: "queued", stage: "Queued for retry", progress: 0, attempts: 0, availableAt: new Date(), cancelRequested: false, leaseToken: null, leaseExpiresAt: null, lastError: null, completedAt: null } });
  });
}

export async function claimRender(db: PrismaClient, workerId: string, now = new Date()) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await db.$transaction(async tx => {
        const expired = { status: "running", leaseExpiresAt: { lte: now } };
        await tx.renderJob.updateMany({ where: { ...expired, cancelRequested: true }, data: { status: "cancelled", stage: "Cancelled", completedAt: now, leaseToken: null, leaseExpiresAt: null } });
        await tx.renderJob.updateMany({ where: { ...expired, attempts: { gte: MAX_ATTEMPTS } }, data: { status: "failed", stage: "Failed", lastError: "Worker stopped repeatedly. Check the worker and retry.", completedAt: now, leaseToken: null, leaseExpiresAt: null } });
        const job = await tx.renderJob.findFirst({ where: { cancelRequested: false, attempts: { lt: MAX_ATTEMPTS }, OR: [
          { status: "queued", availableAt: { lte: now } }, { ...expired },
        ] }, orderBy: { createdAt: "asc" } });
        if (!job) return null;
        const leaseToken = randomUUID();
        const keys = [`uploads/${job.userId}/${job.id}-${leaseToken}.mp4`, `uploads/${job.userId}/${job.id}-${leaseToken}.jpg`];
        const staging = [...JSON.parse(job.stagingJson) as string[], ...keys.map(storedKeyForRender)];
        const claimed = await tx.renderJob.updateMany({ where: { id: job.id, status: job.status, leaseToken: job.leaseToken, attempts: job.attempts, cancelRequested: false }, data: {
          status: "running", stage: "Starting", progress: 1, attempts: { increment: 1 }, workerId, leaseToken,
          heartbeatAt: now, leaseExpiresAt: new Date(now.getTime() + LEASE_MS), startedAt: job.startedAt || now, stagingJson: JSON.stringify(staging),
        } });
        if (!claimed.count) return null;
        return { job: await tx.renderJob.findUniqueOrThrow({ where: { id: job.id } }), keys };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 10000, maxWait: 10000 });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034" && attempt < 2) continue;
      throw error;
    }
  }
  return null;
}

export async function heartbeat(db: PrismaClient, job: Pick<RenderJob, "id" | "leaseToken">, stage?: string, progress?: number) {
  const now = new Date();
  const result = await db.renderJob.updateMany({ where: { id: job.id, leaseToken: job.leaseToken, status: "running", cancelRequested: false, leaseExpiresAt: { gt: now } },
    data: { heartbeatAt: now, leaseExpiresAt: new Date(now.getTime() + LEASE_MS), ...(stage ? { stage, progress } : {}) } });
  return result.count === 1;
}

export async function assertProjectIdle(tx: Prisma.TransactionClient, projectId: string, userId: string) {
  if (await tx.renderJob.count({ where: { projectId, userId, status: { in: ["queued", "running"] } } })) throw new StoryboardError("Cancel or finish active renders before editing or deleting this storyboard.", 409);
}
