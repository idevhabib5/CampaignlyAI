import { runBradleyFilter } from "../ads/bradley";
import { storyboardSchema, type PlannerContext, type Storyboard } from "./schema";

export class StoryboardError extends Error {
  constructor(message: string, readonly status = 422) { super(message); }
}

export function validateStoryboard(raw: unknown, context: PlannerContext): Storyboard {
  const parsed = storyboardSchema.safeParse(raw);
  if (!parsed.success) throw new StoryboardError(parsed.error.issues.slice(0, 5).map(issue => `${issue.path.join(".")}: ${issue.message}`).join("; "));
  const plan = parsed.data;
  const fail = (message: string): never => { throw new StoryboardError(message); };
  if (plan.durationMs !== context.brief.durationSec * 1000 || plan.aspectRatio !== context.brief.aspectRatio) fail("Plan duration and format must match the brief.");
  if (plan.scenes.reduce<number>((sum, scene) => sum + scene.durationMs, plan.endCard.durationMs) !== plan.durationMs) fail("Scene durations plus the end card must equal the requested duration.");
  if (plan.endCard.businessName !== context.copy.businessName || plan.endCard.cta !== context.copy.cta || plan.endCard.logoAssetId !== context.brief.logoAssetId) fail("The end card must use the confirmed business, CTA and selected logo.");
  for (const [index, scene] of plan.scenes.entries()) {
    const asset = context.assets.find(asset => asset.id === scene.assetId);
    if (!asset || !context.brief.assetIds.includes(scene.assetId)) fail(`Scene ${index + 1} references an unselected or unavailable asset.`);
    if (asset!.mediaType === "video") {
      if (!scene.clip || scene.clip.endMs > asset!.durationMs! || scene.clip.endMs - scene.clip.startMs !== scene.durationMs) fail(`Scene ${index + 1} has an invalid clip range.`);
      if (scene.motion !== "none") fail("Image motion cannot be applied to video clips.");
    } else if (scene.clip !== null) fail("Still images cannot have clip ranges.");
    if (index === 0 && (scene.transition !== "cut" || scene.transitionMs !== 0)) fail("The first scene must start with a cut.");
    if ((scene.transition === "cut" && scene.transitionMs !== 0) || (scene.transition === "fade" && scene.transitionMs !== 300)) fail("Use a cut (0ms) or fade (300ms).");
    if (scene.audio.mode === "original" && (context.brief.audio !== "original" || !asset!.hasAudio || asset!.mediaType !== "video")) fail("Original audio is unavailable or was not selected.");
    if (scene.audio.mode === "mute" && scene.audio.volume !== 0) fail("Muted scenes must have zero volume.");
    for (const overlay of scene.overlays) {
      if (!context.copy[overlay.source] || overlay.text !== context.copy[overlay.source]) fail("Overlay copy must exactly match an approved business fact, confirmed offer or CTA.");
      if (overlay.startMs >= overlay.endMs || overlay.endMs > scene.durationMs || overlay.endMs - overlay.startMs < 500) fail("Overlay timings must remain within their scene and last at least 500ms.");
    }
  }
  // Only displayed text is checked. Unused profile text cannot inject commands or
  // become a claim simply by appearing in model context.
  const copy = plan.scenes.flatMap(scene => scene.overlays.map(overlay => overlay.text)).join("\n");
  const review = runBradleyFilter({ headline: plan.endCard.businessName, primaryText: copy || plan.endCard.cta, cta: plan.endCard.cta, industry: context.business.industry, mode: "deploy" });
  const blockingNotes = review.notes.filter(note => !note.startsWith("Headline is long") && !note.startsWith("Bradley Filter:"));
  if (review.status === "fail" || blockingNotes.length) fail("Review the source copy before planning: " + blockingNotes.join(" "));
  return plan;
}
