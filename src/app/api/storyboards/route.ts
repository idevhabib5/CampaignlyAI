import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleApiError, jsonOk } from "@/lib/api";
import { requireEntitlement } from "@/lib/entitlements";
import { generateStoryboardJson, isLiveAdsAiConfigured } from "@/lib/services/ai";
import { briefSchema, storyboardSchema } from "@/lib/services/storyboard/schema";
import { createStoryboardProject, readStoryboardProject, saveStoryboardProject } from "@/lib/services/storyboard/projects";
import { StoryboardError } from "@/lib/services/storyboard/validate";
import { assertProjectIdle } from "@/lib/services/render/jobs";
import { withBusinessState } from "@/lib/services/onboarding/business-state";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const createSchema = z.object({ name: z.string().trim().min(1).max(80), brief: briefSchema, useTemplate: z.boolean().default(false) }).strict();
const saveSchema = z.object({ id: z.string().min(1).max(100), revision: z.number().int().positive(), plan: storyboardSchema }).strict();
async function body(req: Request) {
  const text = await req.text();
  if (text.length > 64000) throw new StoryboardError("Storyboard request is too large.", 413);
  try { return JSON.parse(text); } catch { throw new StoryboardError("Send valid JSON.", 400); }
}
export async function GET(req: Request) {
  try {
    const { id: userId } = await requireSession();
    const id = new URL(req.url).searchParams.get("id");
    if (id) return jsonOk({ project: await readStoryboardProject(prisma, userId, id) });
    const projects = await prisma.videoProject.findMany({ where: { userId }, orderBy: { updatedAt: "desc" }, take: 50,
      select: { id: true, name: true, source: true, revision: true, updatedAt: true, status: true } });
    return jsonOk({ projects, liveAi: isLiveAdsAiConfigured() });
  } catch (error) { return handleApiError(error); }
}
export async function POST(req: Request) {
  try {
    const { id: userId } = await requireSession();
    await requireEntitlement(userId, "generate_ad");
    const data = createSchema.parse(await body(req));
    const provider = !data.useTemplate && isLiveAdsAiConfigured() ? generateStoryboardJson : undefined;
    const project = await createStoryboardProject(prisma, userId, data, provider);
    return jsonOk({ project: await readStoryboardProject(prisma, userId, project.id) }, 201);
  } catch (error) { return handleApiError(error); }
}
export async function PATCH(req: Request) {
  try {
    const { id: userId } = await requireSession();
    await requireEntitlement(userId, "generate_ad");
    const data = saveSchema.parse(await body(req));
    await saveStoryboardProject(prisma, userId, data.id, data.revision, data.plan);
    return jsonOk({ project: await readStoryboardProject(prisma, userId, data.id) });
  } catch (error) { return handleApiError(error); }
}
export async function DELETE(req: Request) {
  try {
    const { id: userId } = await requireSession();
    const { id } = z.object({ id: z.string().min(1).max(100) }).strict().parse(await body(req));
    const removed = await withBusinessState(prisma, userId, async tx => {
      await assertProjectIdle(tx, id, userId);
      return tx.videoProject.deleteMany({ where: { id, userId } });
    });
    if (!removed.count) throw new StoryboardError("Storyboard not found.", 404);
    return jsonOk({ deleted: true });
  } catch (error) { return handleApiError(error); }
}
