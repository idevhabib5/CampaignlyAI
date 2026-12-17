import { z } from "zod";

export const briefSchema = z.object({
  assetIds: z.array(z.string().min(1).max(100)).min(1).max(10).refine(ids => new Set(ids).size === ids.length, "Select each asset only once."),
  objective: z.enum(["AWARENESS", "TRAFFIC", "LEADS", "SALES"]),
  durationSec: z.union([z.literal(15), z.literal(30)]),
  aspectRatio: z.enum(["9:16", "1:1", "16:9"]),
  cta: z.enum(["Learn More", "Shop Now", "Book Now", "Sign Up", "Get Offer", "Contact Us"]),
  offer: z.string().trim().max(100).default(""),
  offerConfirmed: z.boolean().default(false),
  audio: z.enum(["mute", "original"]).default("mute"),
  logoAssetId: z.string().min(1).max(100).nullable().default(null),
}).strict().refine(brief => !brief.offer || brief.offerConfirmed, "Confirm that the offer is accurate before using it.");

export const copyKeys = ["businessName", "services", "location", "offer", "cta"] as const;
const overlaySchema = z.object({
  source: z.enum(copyKeys), text: z.string().min(1).max(100),
  startMs: z.number().int().min(0), endMs: z.number().int().positive(),
  position: z.enum(["top", "center", "bottom"]),
}).strict();
export const sceneSchema = z.object({
  assetId: z.string().min(1).max(100),
  durationMs: z.number().int().min(1000).max(10000),
  clip: z.object({ startMs: z.number().int().min(0), endMs: z.number().int().positive() }).strict().nullable(),
  framing: z.object({ fit: z.enum(["contain", "cover"]), anchor: z.enum(["center", "top", "bottom", "left", "right"]) }).strict(),
  motion: z.enum(["none", "slow_zoom"]),
  transition: z.enum(["cut", "fade"]),
  transitionMs: z.number().int().min(0).max(500),
  overlays: z.array(overlaySchema).max(2),
  audio: z.object({ mode: z.enum(["mute", "original"]), volume: z.number().min(0).max(1) }).strict(),
}).strict();
export const storyboardSchema = z.object({
  version: z.literal(1),
  durationMs: z.union([z.literal(15000), z.literal(30000)]),
  aspectRatio: z.enum(["9:16", "1:1", "16:9"]),
  scenes: z.array(sceneSchema).min(2).max(8),
  endCard: z.object({ durationMs: z.literal(3000), businessName: z.string().min(1).max(100), cta: z.string().min(1).max(100), logoAssetId: z.string().max(100).nullable() }).strict(),
}).strict();

export type VideoBrief = z.infer<typeof briefSchema>;
export type Storyboard = z.infer<typeof storyboardSchema>;
export type CopyKey = typeof copyKeys[number];
export type PlannerContext = {
  businessId: string;
  business: { name: string; industry: string; audience: string; tone: string };
  brand: { primary: string; secondary: string; font: "system" | "display" | "serif" | "rounded" | "mono" };
  brief: VideoBrief;
  copy: Partial<Record<CopyKey, string>>;
  assets: Array<{ id: string; mediaType: "image" | "video"; width: number; height: number; durationMs: number | null; hasAudio: boolean; inspectedAt: string }>;
};
