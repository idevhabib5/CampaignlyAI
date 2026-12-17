import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleApiError, jsonOk } from "@/lib/api";
import { requireEntitlement } from "@/lib/entitlements";
import { enqueueRender, controlRender } from "@/lib/services/render/jobs";
import { renderOptionsSchema } from "@/lib/services/render/types";
import { StoryboardError } from "@/lib/services/storyboard/validate";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const select = { id: true, projectId: true, projectRevision: true, status: true, stage: true, progress: true, attempts: true, lastError: true, createdAt: true, cancelRequested: true,
  outputAsset: { select: { id: true, url: true, thumbnailUrl: true, filename: true } } } as const;
async function body(req: Request) {
  const text = await req.text();
  if (text.length > 4000) throw new StoryboardError("Request too large.", 413);
  try { return JSON.parse(text); } catch { throw new StoryboardError("Send valid JSON.", 400); }
}
export async function GET(req: Request) {
  try {
    const { id: userId } = await requireSession();
    const projectId = new URL(req.url).searchParams.get("projectId");
    return jsonOk({ jobs: await prisma.renderJob.findMany({ where: { userId, ...(projectId ? { projectId } : {}) }, select, orderBy: { createdAt: "desc" }, take: 30 }) });
  } catch (error) { return handleApiError(error); }
}
export async function POST(req: Request) {
  try {
    const { id: userId } = await requireSession();
    await requireEntitlement(userId, "generate_ad");
    const data = z.object({ projectId: z.string().min(1).max(100), revision: z.number().int().positive(), options: renderOptionsSchema }).strict().parse(await body(req));
    const job = await enqueueRender(prisma, userId, data.projectId, data.revision, data.options);
    return jsonOk({ job: await prisma.renderJob.findUnique({ where: { id: job.id }, select }) }, 202);
  } catch (error) { return handleApiError(error); }
}
export async function PATCH(req: Request) {
  try {
    const { id: userId } = await requireSession();
    const data = z.object({ id: z.string().min(1).max(100), action: z.enum(["cancel", "retry"]) }).strict().parse(await body(req));
    if (data.action === "retry") await requireEntitlement(userId, "generate_ad");
    const job = await controlRender(prisma, userId, data.id, data.action);
    return jsonOk({ job: await prisma.renderJob.findUnique({ where: { id: job.id }, select }) });
  } catch (error) { return handleApiError(error); }
}
