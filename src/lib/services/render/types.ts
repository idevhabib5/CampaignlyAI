import { z } from "zod";
export const renderOptionsSchema = z.object({
  resolution: z.union([z.literal(720), z.literal(1080)]).default(1080),
  includeCaptions: z.boolean().default(false),
  captionsConfirmed: z.boolean().default(false),
}).strict().refine(value => !value.includeCaptions || value.captionsConfirmed, "Review and confirm caption text and timing before including captions.");
export type RenderOptions = z.infer<typeof renderOptionsSchema>;
export const assetSnapshotSchema = z.array(z.object({
  id: z.string(), storageKey: z.string(), contentHash: z.string().nullable(),
  captionTrackUrl: z.string().nullable(), captions: z.string().nullable(),
  width: z.number(), height: z.number(), durationMs: z.number().nullable(),
  mediaType: z.enum(["image", "video"]), hasAudio: z.boolean(),
}).strict()).min(1).max(11);
export type RenderAsset = z.infer<typeof assetSnapshotSchema>[number];
export const LEASE_MS = 90000;
export const MAX_ATTEMPTS = 3;
export const activeJobStatuses = ["queued", "running"];
export function outputSize(ratio: "9:16" | "1:1" | "16:9", shortEdge: number) {
  const longEdge = shortEdge * 16 / 9;
  return ratio === "9:16" ? { width: shortEdge, height: longEdge } : ratio === "16:9" ? { width: longEdge, height: shortEdge } : { width: shortEdge, height: shortEdge };
}
