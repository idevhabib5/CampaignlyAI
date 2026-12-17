import { z } from "zod";
import { identitySchema, type Identity } from "../brand/identity";
import {
  BRAND_TONES,
  BRAND_FONTS,
  COMMUNICATION_STYLES,
  INDUSTRIES,
  parseJson,
} from "@/lib/utils";

export const labels = {
  businessName: "Business name",
  industry: "Industry",
  industryOther: "Describe your industry",
  category: "Service category",
  location: "City or service area",
  services: "Services and offer",
  targetAudience: "Ideal customers",
  brandTone: "Brand tone",
  communicationStyle: "Reply style",
  brandFont: "Font style",
  website: "Website",
  logoUrl: "Logo",
  primary: "Primary colour",
  secondary: "Accent colour",
};
export type Field = keyof typeof labels;
export type Profile = Record<Field, string>;
export const fields = Object.keys(labels) as Field[];
export const choices: Partial<
  Record<Field, readonly { value: string; label: string }[]>
> = {
  industry: INDUSTRIES.map((value) => ({ value, label: value })),
  brandTone: BRAND_TONES,
  communicationStyle: COMMUNICATION_STYLES,
  brandFont: BRAND_FONTS,
};
export const steps = ["Choose", "Details", "Review", "Workspace"];
export type Method = "website" | "describe" | "guided";
export type Draft = {
  identity?: Identity;
  step: number;
  method: Method;
  description: string;
  form: Profile;
  sources: Partial<Record<Field, string>>;
  warnings: string[];
};
export function initialDraft(
  b?: Partial<Profile> & { brandColors?: string; onboardingStep?: number },
): Draft {
  const colors =
    parseJson<{ primary?: string; secondary?: string }>(b?.brandColors, {}) ||
    {};
  const form = Object.fromEntries(
    fields.map((k) => [k, b?.[k] || ""]),
  ) as Profile;
  if (
    form.businessName === "My Business" ||
    (form.businessName.endsWith("'s Business") && !b?.category)
  )
    form.businessName = "";
  if (!b?.category && form.industry === "Local Services") form.industry = "";
  const sources: Draft["sources"] = {};
  for (const key of fields)
    if (
      form[key] &&
      !["brandTone", "communicationStyle", "brandFont"].includes(key)
    )
      sources[key] = "Saved";
  if (colors.primary) sources.primary = "Saved";
  if (colors.secondary) sources.secondary = "Saved";
  return {
    step: 0,
    method: "guided",
    description: "",
    sources,
    warnings: [],
    form: {
      ...form,
      primary: colors.primary || "#0f766e",
      secondary: colors.secondary || "#ea580c",
      brandTone: form.brandTone || "professional",
      brandFont: form.brandFont || "system",
      communicationStyle: form.communicationStyle || "friendly",
    },
  };
}
export const draftSchema = z.object({
  identity: identitySchema.optional(),
  step: z.number().int().min(0).max(2),
  method: z.enum(["website", "describe", "guided"]),
  description: z.string().max(6000),
  form: z.object(
    Object.fromEntries(
      fields.map((k) => [k, z.string().max(k === "services" ? 3000 : 1000)]),
    ) as Record<Field, z.ZodString>,
  ),
  sources: z.record(z.string(), z.string().max(2048)),
  warnings: z.array(z.string().max(300)).max(8),
});

export function mergeSuggestions(
  d: Draft,
  values: Partial<Profile>,
  sources: Draft["sources"],
  warnings: string[],
): Draft {
  const next = {
    ...d,
    step: 2,
    warnings,
    form: { ...d.form },
    sources: { ...d.sources },
  };
  const defaults = initialDraft().form;
  for (const k of fields) {
    if (d.sources[k] && !["You", "Saved"].includes(d.sources[k]!)) {
      next.form[k] = defaults[k];
      delete next.sources[k];
    }
    if (!values[k] || ["You", "Saved"].includes(d.sources[k] || "")) continue;
    if (choices[k] && !choices[k]?.some((o) => o.value === values[k])) continue;
    next.form[k] = values[k]!;
    next.sources[k] = sources[k] || "AI suggestion";
  }
  return next;
}
