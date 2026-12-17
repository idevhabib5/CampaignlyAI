import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { jsonOk, jsonError, handleApiError } from "@/lib/api";
import { assertWebsiteImport } from "@/lib/services/onboarding/business-policy";
import { withBusinessState } from "@/lib/services/onboarding/business-state";
import { websiteUrl } from "@/lib/services/onboarding/website";
import { extractBrand } from "@/lib/services/brand/engine";

export const runtime = "nodejs";
export const maxDuration = 75;
const cache = new Map<
  string,
  { until: number; result: Awaited<ReturnType<typeof extractBrand>> }
>();
const active = new Set<string>();
const limits = new Map<string, number>();
export async function POST(req: Request) {
  try {
    const { id } = await requireSession();
    const { url } = z
      .object({ url: z.string().trim().min(1).max(1500) })
      .strict()
      .parse(await req.json());
    const site = websiteUrl(url).href;
    const check = () =>
      withBusinessState(prisma, id, async (_, state) =>
        assertWebsiteImport(state.business, site),
      );
    await check();
    const key = id + " " + site,
      now = Date.now();
    const hit = cache.get(key);
    if (hit && hit.until > now) return jsonOk(hit.result);
    for (const [user, until] of limits) if (until <= now) limits.delete(user);
    if (active.size >= 2 || active.has(id) || limits.has(id))
      return jsonError("Brand analysis is busy. Try again shortly.", 429);
    active.add(id);
    limits.set(id, now + 15000);
    try {
      const result = await extractBrand(site).catch((error) => {
        const message = String(error);
        if (/robots\.txt|access restrictions/.test(message))
          return "This site restricts automated access. Enter your branding manually.";
        if (/launch|executable/i.test(message))
          return "The brand browser is unavailable. Ask the administrator to configure Chromium.";
        return "Unable to render this public website. Check the address or use the manual brand controls.";
      });
      if (typeof result === "string") return jsonError(result, 422);
      await check();
      if (cache.size >= 16) cache.delete(cache.keys().next().value!);
      cache.set(key, { until: Date.now() + 600000, result });
      return jsonOk(result);
    } finally {
      active.delete(id);
    }
  } catch (error) {
    return handleApiError(error);
  }
}
