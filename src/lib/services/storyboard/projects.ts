import type { PrismaClient } from "@prisma/client";
import { withBusinessState } from "../onboarding/business-state";
import { briefSchema, type Storyboard, type VideoBrief } from "./schema";
import { contextHash, loadContext } from "./context";
import { planStoryboard, type PlannerProvider } from "./planner";
import { StoryboardError, validateStoryboard } from "./validate";
import { assertProjectIdle } from "../render/jobs";

export async function createStoryboardProject(db: PrismaClient, userId: string, input: { name: string; brief: VideoBrief }, provider?: PlannerProvider) {
  const brief = briefSchema.parse(input.brief);
  const context = await withBusinessState(db, userId, (tx, state) => loadContext(tx, userId, state.business, brief));
  const generated = await planStoryboard(context, provider);
  const hash = contextHash(context);
  return withBusinessState(db, userId, async (tx, state) => {
    const current = await loadContext(tx, userId, state.business, brief);
    if (contextHash(current) !== hash) throw new StoryboardError("Business details or media changed during generation. Generate a fresh plan.", 409);
    validateStoryboard(generated.plan, current);
    return tx.videoProject.create({ data: {
      userId, businessId: context.businessId, name: input.name,
      briefJson: JSON.stringify(brief), storyboardJson: JSON.stringify(generated.plan), contextJson: JSON.stringify(context), contextHash: hash,
      source: generated.source, model: generated.model, warning: generated.warning, attempts: generated.attempts, validatedAt: new Date(),
      assets: { create: context.assets.map(asset => ({ assetId: asset.id })) },
    } });
  });
}

export async function readStoryboardProject(db: PrismaClient, userId: string, id: string) {
  return withBusinessState(db, userId, async (tx, state) => {
    const project = await tx.videoProject.findFirst({ where: { id, userId } });
    if (!project) throw new StoryboardError("Storyboard not found.", 404);
    let staleReason: string | null = null;
    try {
      const current = await loadContext(tx, userId, state.business, briefSchema.parse(JSON.parse(project.briefJson)));
      if (contextHash(current) !== project.contextHash) staleReason = "Business details or media changed. Generate a new storyboard before using this plan.";
      else validateStoryboard(JSON.parse(project.storyboardJson), current);
    } catch { staleReason = "Source media or business details are no longer valid. Generate a new storyboard."; }
    return { ...project, brief: JSON.parse(project.briefJson), plan: JSON.parse(project.storyboardJson), context: JSON.parse(project.contextJson), staleReason };
  });
}

export async function saveStoryboardProject(db: PrismaClient, userId: string, id: string, revision: number, plan: Storyboard) {
  return withBusinessState(db, userId, async (tx, state) => {
    await assertProjectIdle(tx, id, userId);
    const project = await tx.videoProject.findFirst({ where: { id, userId } });
    if (!project) throw new StoryboardError("Storyboard not found.", 404);
    if (project.revision !== revision) throw new StoryboardError("This storyboard was edited elsewhere. Reload before saving.", 409);
    const context = await loadContext(tx, userId, state.business, briefSchema.parse(JSON.parse(project.briefJson)));
    if (contextHash(context) !== project.contextHash) throw new StoryboardError("Source details changed. Generate a new storyboard before editing.", 409);
    const validated = validateStoryboard(plan, context);
    const saved = await tx.videoProject.updateMany({ where: { id, userId, revision }, data: { storyboardJson: JSON.stringify(validated), revision: { increment: 1 }, validatedAt: new Date() } });
    if (!saved.count) throw new StoryboardError("This storyboard was edited elsewhere. Reload before saving.", 409);
    return tx.videoProject.findUniqueOrThrow({ where: { id } });
  });
}
