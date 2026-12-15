import { z } from "zod";
import { draftSchema } from "./profile";

export function readStoredDraft(raw: string | null | undefined) {
  if (raw == null) return { draft: null, invalidDraft: false };
  try {
    const parsed = draftSchema.safeParse(JSON.parse(raw));
    if (parsed.success) return { draft: parsed.data, invalidDraft: false };
  } catch {
    // Never log or discard the stored business information.
  }
  return { draft: null, invalidDraft: true };
}

const optionalText = z
  .string()
  .nullish()
  .transform((value) => value ?? "");
const businessSchema = z.object({
  businessName: z.string(),
  industry: z.string(),
  onboardingComplete: z.boolean(),
  category: optionalText,
  industryOther: optionalText,
  location: optionalText,
  services: optionalText,
  targetAudience: optionalText,
  website: optionalText,
  brandTone: optionalText,
  brandFont: optionalText,
  communicationStyle: optionalText,
  brandColors: optionalText,
  logoUrl: optionalText,
});
export const workspaceSchema = z
  .object({
    business: businessSchema.nullable(),
    draft: draftSchema.nullable(),
    invalidDraft: z.boolean().default(false),
    confirmed: z.boolean(),
    ad: z
      .object({
        id: z.string(),
        headline: z.string(),
        primaryText: z.string(),
        description: z.string().nullable(),
        cta: z.string(),
        complianceStatus: z.string(),
      })
      .nullable(),
    removed: z.boolean(),
    reply: z.string().nullish(),
  })
  .refine((data) => !data.confirmed || data.business?.onboardingComplete);
