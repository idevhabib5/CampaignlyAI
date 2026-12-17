import { z } from "zod";
const short = z.string().max(300);
const values = z
  .record(z.string().max(60), short)
  .refine((x) => Object.keys(x).length <= 30);
export const colorRoles = [
  "primary",
  "secondary",
  "accent",
  "background",
  "surface",
  "heading",
  "body",
  "border",
  "navigation",
  "navigationBackground",
  "link",
  "buttonText",
] as const;
export function swatch(
  hex: string,
  source = "Manual",
  evidence = "User override",
  confidence = 1,
) {
  return {
    hex,
    rgb: [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)),
    source,
    evidence,
    confidence,
  };
}
export const identitySchema = z.object({
  site: z.string().max(1500),
  pages: z.array(z.string().max(1500)).max(5),
  warnings: z.array(short).max(10),
  colors: z.partialRecord(
    z.enum(colorRoles),
    z.object({
      hex: z.string().regex(/^#[a-f0-9]{6}$/i),
      rgb: z.array(z.number().int().min(0).max(255)).length(3),
      source: short,
      evidence: short,
      confidence: z.number().min(0).max(1),
    }),
  ),
  fonts: z.partialRecord(
    z.enum(["heading", "body", "navigation", "button"]),
    values,
  ),
  design: values,
  confidence: z.number().min(0).max(1),
  logo: z
    .object({
      url: z.string().max(1500),
      source: short,
      confidence: z.number().min(0).max(1),
    })
    .optional(),
});
export type Identity = z.infer<typeof identitySchema>;
export type Logo = {
  preview: string;
  source: string;
  confidence: number;
  width: number;
  height: number;
};
export function syncIdentity(
  identity: Identity | undefined,
  primary: string,
  accent: string,
  logoUrl: string,
) {
  if (!identity) return;
  const colors = { ...identity.colors };
  if (colors.primary?.hex.toLowerCase() !== primary.toLowerCase())
    colors.primary = swatch(primary);
  if (colors.accent?.hex.toLowerCase() !== accent.toLowerCase())
    colors.accent = swatch(accent);
  return {
    ...identity,
    colors,
    logo: logoUrl
      ? identity.logo?.url === logoUrl
        ? identity.logo
        : { url: logoUrl, source: "Manual", confidence: 1 }
      : undefined,
  };
}
