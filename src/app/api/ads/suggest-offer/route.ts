import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";
import { generateAdContent, isLiveAdsAiConfigured } from "@/lib/services/ai";

const schema = z.object({
  objective: z.enum(["LEAD_GENERATION", "TRAFFIC", "AWARENESS", "SALES"]),
  industry: z.string().trim().min(1).max(100),
  currentOffer: z.string().trim().max(2000).optional(),
});

export async function POST(req: Request) {
  try {
    const session = await requireSession();
    const input = schema.parse(await req.json());
    const business = await prisma.businessProfile.findUnique({ where: { userId: session.id } });
    if (!business) return jsonError("Complete your business profile before generating a suggestion.", 400);

    const result = await generateAdContent({
      businessName: business.businessName,
      industry: input.industry,
      brandTone: business.brandTone,
      communicationStyle: business.communicationStyle,
      targetAudience: business.targetAudience,
      services: [business.services, input.currentOffer && `Current user-provided offer: ${input.currentOffer}`].filter(Boolean).join("\n"),
      location: business.location,
      objective: input.objective,
    });
    const suggestion = [result.headline, result.primaryText].filter(Boolean).join("\n\n").slice(0, 1200);
    return jsonOk({ suggestion, aiMode: isLiveAdsAiConfigured() ? "live" : "demo" });
  } catch (error) {
    return handleApiError(error);
  }
}
