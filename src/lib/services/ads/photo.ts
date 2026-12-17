import { z } from "zod";

export const recipe = z.object({
  photo: z.string().regex(/^[\w-]{1,100}$/),
  promotion: z.string().trim().min(1).max(120),
  fit: z.boolean(),
  position: z.number().int().min(0).max(100),
  accent: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .nullable(),
  headline: z.string().trim().min(1).max(150),
  primaryText: z.string().trim().min(1).max(2000),
  cta: z.enum(["Learn More", "Sign Up", "Book Now", "Contact Us"]),
});
export type Recipe = z.infer<typeof recipe>;
export const snapshot = recipe.extend({
  mediaId: z.string(),
  revision: z.number().int().positive(),
  businessId: z.string(),
  name: z.string(),
});
export type Draft = z.infer<typeof snapshot> & {
  id: string;
  url: string;
  status: string;
};
export function suggest(
  photo: string,
  promotion: string,
  name: string,
  accent: string | null,
): Recipe {
  const general = promotion === name;
  return {
    photo,
    promotion,
    fit: false,
    position: 50,
    accent,
    headline: promotion.slice(0, 150),
    primaryText: general
      ? "Discover what " +
        name +
        " has to offer. Get in touch to find out more."
      : name +
        " • " +
        promotion +
        "\n\nLearn more about what's included and how to get started.",
    cta: /\b(book|appointment|reservation)\b/i.test(promotion)
      ? "Book Now"
      : /\b(register|registration|sign up)\b/i.test(promotion)
        ? "Sign Up"
        : "Learn More",
  };
}
export function parsePhoto(value: string | null) {
  try {
    return snapshot.parse(JSON.parse(value || ""));
  } catch {
    return null;
  }
}
