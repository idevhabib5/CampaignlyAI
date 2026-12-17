export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { generateBriefSchema } from "@/lib/services/ads/validation";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";
import { runResearchPoweredGenerate } from "@/lib/services/ads/generate";
import { isLiveAdsAiConfigured } from "@/lib/services/ai";

const schema = generateBriefSchema;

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
