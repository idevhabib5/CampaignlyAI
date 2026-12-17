import type { PrismaClient, RenderJob } from "@prisma/client";
import { withBusinessState } from "../onboarding/business-state";
import { StoryboardError } from "../storyboard/validate";
import { putObject, deleteObject, storedKeyForRender } from "../media/storage";
import { claimRender, heartbeat, renderSnapshot } from "./jobs";
import { renderOptionsSchema, LEASE_MS } from "./types";
import { renderVideo } from "./renderer";

export async function verifyRenderSnapshot(db: PrismaClient, job: RenderJob) {
  return withBusinessState(db, job.userId, async (tx, state) => {
    if (!job.projectId) throw new StoryboardError("The storyboard was deleted.", 409);
    const snapshot = await renderSnapshot(tx, job.userId, job.projectId, job.projectRevision, state.business, renderOptionsSchema.parse(JSON.parse(job.optionsJson)));
    if (snapshot.project.contextHash !== job.contextHash || JSON.stringify(snapshot.assets) !== job.assetsJson || JSON.stringify(snapshot.plan) !== job.planJson) throw new StoryboardError("Source details changed. Submit a fresh render.", 409);
    return snapshot;
  });
}

/** Old terminal attempts keep durable artifact references until cleanup succeeds. */
export async function cleanupRenderArtifacts(db: PrismaClient, before = new Date(Date.now() - LEASE_MS)) {
  const jobs = await db.renderJob.findMany({ where: { status: { in: ["succeeded", "failed", "cancelled"] }, stagingJson: { not: "[]" }, updatedAt: { lt: before } }, include: { outputAsset: true }, take: 20 });
  for (const job of jobs) {
    const retain = [job.outputAsset?.storageKey, job.outputAsset?.thumbnailStorageKey];
    const removed = await Promise.allSettled((JSON.parse(job.stagingJson) as string[]).filter(key => !retain.includes(key)).map(deleteObject));
    if (removed.every(result => result.status === "fulfilled")) await db.renderJob.updateMany({ where: { id: job.id, status: job.status, stagingJson: job.stagingJson }, data: { stagingJson: "[]" } });
  }
}

export async function runNextRender(db: PrismaClient, workerId: string, shutdown?: AbortSignal) {
  const claimed = await claimRender(db, workerId);
  if (!claimed) { await cleanupRenderArtifacts(db); return false; }
  const { job, keys } = claimed;
  const controller = new AbortController();
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(600000), ...(shutdown ? [shutdown] : [])]);
  let beat: Promise<void> | undefined;
  const timer = setInterval(() => {
    if (beat) return;
    beat = heartbeat(db, job).then(ok => { if (!ok) controller.abort(); }).catch(() => controller.abort()).finally(() => { beat = undefined; });
  }, 5000);
  const progress = async (stage: string, percent: number) => {
    signal.throwIfAborted();
    if (!await heartbeat(db, job, stage, percent)) { controller.abort(); throw Error("Worker lease lost or render cancelled."); }
  };
  let published = false;
  try {
    const snapshot = await verifyRenderSnapshot(db, job);
    const currentKeys = keys.map(storedKeyForRender);
    await Promise.allSettled((JSON.parse(job.stagingJson) as string[]).filter(key => !currentKeys.includes(key)).map(deleteObject));
    const rendered = await renderVideo({ userId: job.userId, plan: snapshot.plan, context: snapshot.context, assets: snapshot.assets,
      options: renderOptionsSchema.parse(JSON.parse(job.optionsJson)), signal, progress });
    await progress("Saving video to library", 97);
    const output = await putObject({ key: keys[0], body: rendered.buffer, contentType: "video/mp4", signal });
    const thumbnail = await putObject({ key: keys[1], body: rendered.metadata.thumbnail!, contentType: "image/jpeg", signal });
    signal.throwIfAborted();
    await withBusinessState(db, job.userId, async (tx, state) => {
      const live = await tx.renderJob.findFirst({ where: { id: job.id, leaseToken: job.leaseToken, status: "running", cancelRequested: false, leaseExpiresAt: { gt: new Date() } } });
      if (!live) throw new StoryboardError("Worker lease lost or render cancelled.", 409);
      const current = await renderSnapshot(tx, job.userId, job.projectId!, job.projectRevision, state.business, renderOptionsSchema.parse(JSON.parse(job.optionsJson)));
      if (current.project.contextHash !== job.contextHash || JSON.stringify(current.assets) !== job.assetsJson || JSON.stringify(current.plan) !== job.planJson) throw new StoryboardError("Source details changed during rendering. Submit a fresh render.", 409);
      const { ext, thumbnail: _preview, contentHash, ...metadata } = rendered.metadata;
      void ext; void _preview;
      const asset = await tx.mediaAsset.create({ data: {
        ...metadata, contentHash: null, userId: job.userId, businessId: current.context.businessId,
        filename: `${current.project.name}-r${job.projectRevision}.mp4`, url: output.url, storageKey: output.storageKey,
        thumbnailUrl: thumbnail.url, thumbnailStorageKey: thumbnail.storageKey,
        source: "storyboard_render", placement: current.plan.aspectRatio === "9:16" ? "story_reels" : current.plan.aspectRatio === "1:1" ? "feed_square" : "landscape",
        brandApplied: true, notes: `Rendered storyboard revision ${job.projectRevision}`,
        analysisJson: JSON.stringify({ ...JSON.parse(metadata.analysisJson), contentHash, projectId: job.projectId, revision: job.projectRevision }),
      } });
      const complete = await tx.renderJob.updateMany({ where: { id: job.id, leaseToken: job.leaseToken, status: "running", cancelRequested: false, leaseExpiresAt: { gt: new Date() } }, data: {
        status: "succeeded", stage: "Ready", progress: 100, outputAssetId: asset.id, completedAt: new Date(), lastError: null, leaseToken: null, leaseExpiresAt: null,
      } });
      if (!complete.count) throw new StoryboardError("Render ownership changed before publication.", 409);
    });
    published = true;
  } catch (error) {
    const current = await db.renderJob.findUnique({ where: { id: job.id } });
    if (current?.leaseToken === job.leaseToken && current.status === "running") {
      const cancelled = current.cancelRequested;
      const permanent = error instanceof StoryboardError || /source|caption|metadata|25MB|Install|ENOENT/i.test(error instanceof Error ? error.message : "");
      const retry = !cancelled && !permanent && current.attempts < current.maxAttempts;
      const message = error instanceof StoryboardError ? error.message : /ENOENT/.test(String(error)) ? "A source file is missing from the worker storage." : permanent ? "Check source files, captions and FFmpeg availability before retrying." : "Video rendering failed. Check the worker configuration and retry.";
      await db.renderJob.updateMany({ where: { id: job.id, leaseToken: job.leaseToken, status: "running", cancelRequested: cancelled }, data: {
        status: cancelled ? "cancelled" : retry ? "queued" : "failed", stage: cancelled ? "Cancelled" : retry ? "Waiting to retry" : "Failed",
        lastError: cancelled ? null : message, availableAt: new Date(Date.now() + 5000 * current.attempts),
        completedAt: retry ? null : new Date(), leaseToken: null, leaseExpiresAt: null,
      } });
      if (!cancelled) console.error("[render] Attempt failed", { jobId: job.id, attempt: current.attempts, error: error instanceof Error ? error.message : "Unknown error" });
    }
  } finally {
    clearInterval(timer); await beat;
    if (!published) await Promise.allSettled(keys.map(key => deleteObject(storedKeyForRender(key))));
    await cleanupRenderArtifacts(db);
  }
  return true;
}
