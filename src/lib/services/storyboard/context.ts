import { createHash } from "node:crypto";
import type { Prisma, BusinessProfile, MediaAsset } from "@prisma/client";
import { briefSchema, type PlannerContext, type VideoBrief } from "./schema";
import { StoryboardError } from "./validate";

export function makeContext(business: BusinessProfile | null, assets: MediaAsset[], input: VideoBrief): PlannerContext {
  const brief = briefSchema.parse(input);
  if (!business?.identityLockedAt || !business.onboardingComplete) throw new StoryboardError("Confirm your business profile before creating a storyboard.", 409);
  const ids = [...new Set([...brief.assetIds, ...(brief.logoAssetId ? [brief.logoAssetId] : [])])];
  if (assets.length !== ids.length || ids.some(id => !assets.some(asset => asset.id === id))) throw new StoryboardError("One or more selected files are missing or unavailable.");
  const measured = ids.map(id => {
    const asset = assets.find(asset => asset.id === id)!;
    if (asset.userId !== business.userId || asset.businessId !== business.id || !asset.storageKey || !asset.inspectedAt || asset.processingStatus !== "ready" || !asset.width || !asset.height || !["image", "video"].includes(asset.mediaType))
      throw new StoryboardError("Select inspected, ready files belonging to this business. Upload or inspect missing originals first.");
    if (asset.mediaType === "video" && (!asset.durationMs || asset.durationMs < 1000 || asset.hasAudio === null)) throw new StoryboardError("Selected videos need measured duration and audio metadata and must be at least one second long.");
    if (id === brief.logoAssetId && asset.mediaType !== "image") throw new StoryboardError("The logo must be an inspected image.");
    return { id, mediaType: asset.mediaType as "image" | "video", width: asset.width, height: asset.height, durationMs: asset.durationMs, hasAudio: asset.hasAudio === true, inspectedAt: asset.inspectedAt.toISOString() };
  });
  const clean = (value: string | null) => (value || "").replace(/\s+/g, " ").trim();
  const name = clean(business.businessName);
  if (!name || name.length > 100) throw new StoryboardError("The business display name must fit within 100 characters.");
  const services = clean(business.services), location = clean(business.location);
  // Omit long facts rather than truncating a qualifier or inventing a summary.
  const copy: PlannerContext["copy"] = { businessName: name, cta: brief.cta };
  if (services && services.length <= 100) copy.services = services;
  if (location && location.length <= 100) copy.location = location;
  if (brief.offer) copy.offer = brief.offer;
  const colors = business.brandColors?.match(/#[0-9a-fA-F]{6}\b/g) || [];
  const fonts = ["system", "display", "serif", "rounded", "mono"];
  return { businessId: business.id, business: { name, industry: business.industry, audience: clean(business.targetAudience).slice(0, 1000), tone: business.brandTone },
    brand: { primary: colors[0] || "#0f766e", secondary: colors[1] || "#ea580c", font: (fonts.includes(business.brandFont) ? business.brandFont : "system") as PlannerContext["brand"]["font"] },
    brief, copy, assets: measured };
}

export async function loadContext(tx: Prisma.TransactionClient, userId: string, business: BusinessProfile | null, brief: VideoBrief) {
  const ids = [...new Set([...brief.assetIds, ...(brief.logoAssetId ? [brief.logoAssetId] : [])])];
  const assets = await tx.mediaAsset.findMany({ where: { id: { in: ids }, userId } });
  return makeContext(business, assets, brief);
}
export const contextHash = (context: PlannerContext) => createHash("sha256").update(JSON.stringify(context)).digest("hex");
