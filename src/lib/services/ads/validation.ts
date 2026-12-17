import { z } from "zod";

export const generateBriefSchema = z.object({
  objective: z.enum(["LEAD_GENERATION", "TRAFFIC", "AWARENESS", "SALES"]).optional(),
  industry: z.string().trim().min(1).max(100).optional(),
  location: z.string().trim().max(200).optional(),
  language: z.enum(["en", "es"]).optional(),
  usp: z.string().trim().max(2000).optional(),
  landingUrl: z.string().trim().max(2048).refine(value => {
    if (!value) return true;
    try { return ["http:", "https:"].includes(new URL(value).protocol); } catch { return false; }
  }, "Enter a complete http:// or https:// destination URL.").optional(),
  ageMin: z.number().int().min(18).max(65).optional(),
  ageMax: z.number().int().min(18).max(65).optional(),
  gender: z.enum(["all", "male", "female"]).optional(),
  templateId: z.string().max(200).optional(),
  variationCount: z.number().int().min(1).max(5).optional(),
  creativity: z.number().min(0).max(1).optional(),
  primaryTextLength: z.enum(["short", "medium", "long"]).optional(),
  strategies: z.array(z.string().trim().min(1).max(300)).max(5).optional(),
  save: z.boolean().optional(),
}).refine(value => (value.ageMin ?? 25) <= (value.ageMax ?? 45), {
  path: ["ageMax"], message: "Maximum age must be at least the minimum age.",
});

export const editCreativeSchema = z.object({
  id: z.string().min(1),
  headline: z.string().trim().min(1, "Enter a headline.").max(200).optional(),
  primaryText: z.string().trim().min(1, "Enter the ad copy.").max(10000).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  cta: z.string().trim().min(1).max(100).optional(),
});
