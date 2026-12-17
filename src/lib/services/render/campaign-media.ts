/** Campaign checks for completed exports. These are local format checks, not provider approval. */
export type CampaignMedia = {
  source: string; userId: string; businessId: string | null; mediaType: string;
  processingStatus: string; storageKey: string | null; inspectedAt: Date | null;
  width: number | null; height: number | null; durationMs: number | null; placement: string | null;
  renderedBy: { userId: string; status: string } | null;
};
export function campaignMediaIssue(media: CampaignMedia, userId: string, businessId: string | null, placements: string[]): string | null {
  if (media.userId !== userId) return "This media belongs to another account.";
  if (media.processingStatus !== "ready") return "Wait for media processing to finish before using this file.";
  if (media.source !== "storyboard_render") return null;
  if (!businessId || media.businessId !== businessId) return "This video does not belong to the confirmed business.";
  if (!media.renderedBy || media.renderedBy.userId !== userId || media.renderedBy.status !== "succeeded") return "Select a successfully rendered video from your library.";
  if (media.mediaType !== "video" || !media.storageKey || !media.inspectedAt || !media.width || !media.height || !media.durationMs) return "This export is missing its inspected video metadata. Render it again.";
  const ratios: Record<string, number> = { feed_square: 1, story_reels: 9 / 16, landscape: 16 / 9 };
  if (!media.placement || !ratios[media.placement] || Math.abs(media.width / media.height - ratios[media.placement]) > 0.01) return "This export's dimensions do not match its format. Render it again.";
  if (!placements.length || placements.some(placement => placement !== media.placement)) return "Choose the placement matching this video, or render a separate storyboard in the required format.";
  return null;
}
