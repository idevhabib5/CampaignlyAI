export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";
import { runResearchPoweredGenerate } from "@/lib/services/ads/generate";
import { isLiveAdsAiConfigured } from "@/lib/services/ai";

const schema = z.object({
  objective: z.string().optional(),
  industry: z.string().optional(),
  location: z.string().optional(),
  language: z.string().optional(),
  usp: z.string().optional(),
  landingUrl: z.string().optional(),
  ageMin: z.number().optional(),
  ageMax: z.number().optional(),
  gender: z.string().optional(),
  templateId: z.string().optional(),
  variationCount: z.number().min(1).max(5).optional(),
  creativity: z.number().min(0).max(1).optional(),
  primaryTextLength: z.enum(["short", "medium", "long"]).optional(),
  strategies: z.array(z.string()).optional(),
  save: z.boolean().optional(),
});

export async function POST(req: Request) {
  try {
    const session = await requireSession();
    const { requireEntitlement } = await import("@/lib/entitlements");
    await requireEntitlement(session.id, "generate_ad");
    const body = schema.parse(await req.json());

    const business = await prisma.businessProfile.findUnique({ where: { userId: session.id } });
    if (!business?.onboardingComplete && !business?.businessName) {
      return jsonError("Complete onboarding before generating ads", 400);
    }
    if (!business) return jsonError("Business profile required", 400);

    const result = await runResearchPoweredGenerate({
      userId: session.id,
      brief: body,
      save: body.save !== false,
    });

    return jsonOk({
      ...result,
      aiMode: isLiveAdsAiConfigured() ? "live" : "mock_or_unconfigured",
      disclaimer:
        "Bradley Filter is an internal check — not Meta approval. Research scores are observations unless verified via Insights.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
