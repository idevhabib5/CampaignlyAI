export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";
import { getOnboardingRecommendations, isLiveOnboardingAiConfigured } from "@/lib/services/ai";
import { INDUSTRIES } from "@/lib/utils";

const schema = z.object({
  step: z.number().int().min(1).max(5).optional(),
  businessName: z.string().min(2).optional(),
  industry: z.string().optional(),
  industryOther: z.string().optional(),
  category: z.string().optional(),
  brandTone: z.string().optional(),
  brandFont: z.string().optional(),
  communicationStyle: z.string().optional(),
  targetAudience: z.string().optional(),
  website: z.string().optional(),
  location: z.string().optional(),
  services: z.string().optional(),
  brandColors: z.string().optional(),
  logoUrl: z.string().optional(),
  complete: z.boolean().optional(),
  /** When true, call AI and refresh stored recommendations */
  refreshRecommendations: z.boolean().optional(),
});

const INDUSTRY_SET = new Set<string>(INDUSTRIES as unknown as string[]);

function validateStepFields(input: {
  step?: number;
  complete?: boolean;
  businessName: string;
  industry: string;
  industryOther: string | null;
  category: string | null;
  targetAudience: string | null;
  location: string | null;
  services: string | null;
}) {
  const step = input.step ?? 1;
  const errors: string[] = [];

  if (step >= 1 || input.complete) {
    if (!input.businessName.trim() || input.businessName.trim().length < 2) {
      errors.push("Business name is required (min 2 characters)");
    }
    if (!input.industry.trim() || !INDUSTRY_SET.has(input.industry)) {
      errors.push("Select a valid industry");
    }
    if (input.industry === "Other" && !input.industryOther?.trim()) {
      errors.push("Describe your industry when selecting Other");
    }
    if (!input.category?.trim()) {
      errors.push("Service category is required");
    }
  }

  if (step >= 3 || input.complete) {
    if (!input.targetAudience?.trim()) {
      errors.push("Target audience is required");
    }
    if (!input.location?.trim()) {
      errors.push("Location is required");
    }
    if (!input.services?.trim()) {
      errors.push("Services / offer is required");
    }
  }

  if (input.complete) {
    // FR-087: name, industry, offer, audience, location (tone has defaults)
    if (!input.businessName.trim() || !input.industry.trim() || !input.location?.trim() || !input.services?.trim()) {
      errors.push("Business name, industry, location, and offer/services are required to finish");
    }
    if (!input.targetAudience?.trim()) {
      errors.push("Audience is required to finish onboarding");
    }
  }

  return [...new Set(errors)];
}

export async function GET() {
  try {
    const session = await requireSession();
    const business = await prisma.businessProfile.findUnique({ where: { userId: session.id } });
    const liveAi = isLiveOnboardingAiConfigured();
    return jsonOk({
      business,
      aiMode: liveAi ? "live" : "mock_or_unconfigured",
      providers: {
        gemini: Boolean(process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_AI_API_KEY?.trim()),
        groq: Boolean(process.env.GROQ_API_KEY?.trim()),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(req: Request) {
  try {
    const session = await requireSession();
    const data = schema.parse(await req.json());

    const existing = await prisma.businessProfile.findUnique({ where: { userId: session.id } });

    const businessName = data.businessName ?? existing?.businessName ?? "My Business";
    const industry = data.industry ?? existing?.industry ?? "Local Services";
    const industryOther = data.industryOther ?? existing?.industryOther ?? null;
    const category = data.category ?? existing?.category ?? null;
    const brandTone = data.brandTone ?? existing?.brandTone ?? "professional";
    const brandFont = data.brandFont ?? existing?.brandFont ?? "system";
    const communicationStyle =
      data.communicationStyle ?? existing?.communicationStyle ?? "friendly";
    const targetAudience = data.targetAudience ?? existing?.targetAudience ?? null;
    const website = data.website ?? existing?.website ?? null;
    const location = data.location ?? existing?.location ?? null;
    const services = data.services ?? existing?.services ?? null;
    const brandColors = data.brandColors ?? existing?.brandColors ?? null;
    const logoUrl = data.logoUrl ?? existing?.logoUrl ?? null;

    const stepErrors = validateStepFields({
      step: data.step,
      complete: data.complete,
      businessName,
      industry,
      industryOther,
      category,
      targetAudience,
      location,
      services,
    });
    // Only enforce when advancing/completing (client sends step or complete)
    if ((data.complete || typeof data.step === "number") && stepErrors.length) {
      // Soft-save for back navigation to earlier steps without wiping progress:
      // if moving to step 1–2 without complete, only require step-1 fields when step>=1 and data includes those fields.
      if (data.complete || (data.step && data.step >= 3) || data.refreshRecommendations) {
        return jsonError(stepErrors[0], 400);
      }
      if (data.step && data.step >= 1) {
        const early = validateStepFields({
          step: 1,
          businessName,
          industry,
          industryOther,
          category,
          targetAudience,
          location,
          services,
        });
        if (early.length && data.businessName !== undefined) {
          return jsonError(early[0], 400);
        }
      }
    }

    const shouldRefreshAi =
      Boolean(data.refreshRecommendations) ||
      Boolean(data.complete) ||
      (!existing?.aiRecommendations && (data.step === 4 || data.complete));

    let aiRecommendations = existing?.aiRecommendations || null;
    if (shouldRefreshAi) {
      try {
        const recs = await getOnboardingRecommendations({
          businessName,
          industry,
          category,
          brandTone,
          communicationStyle,
          targetAudience,
          location,
          services,
          website,
        });
        aiRecommendations = JSON.stringify(recs);
      } catch (err) {
        if (data.refreshRecommendations || data.complete) {
          const message = err instanceof Error ? err.message : "AI recommendations failed";
          return jsonError(message, 502);
        }
      }
    }

    const payload = {
      businessName,
      industry,
      industryOther: industry === "Other" ? industryOther : null,
      category,
      brandTone,
      brandFont,
      communicationStyle,
      targetAudience,
      website,
      location,
      services,
      brandColors,
      logoUrl,
      onboardingStep: data.step ?? existing?.onboardingStep ?? 1,
      onboardingComplete:
        data.complete === true
          ? true
          : data.complete === false
            ? false
            : (existing?.onboardingComplete ?? false),
      aiRecommendations,
    };

    // Upsert avoids FK/unique races when logo upload and step-save run close together
    const business = await prisma.businessProfile.upsert({
      where: { userId: session.id },
      create: { userId: session.id, ...payload },
      update: payload,
    });

    return jsonOk({ business });
  } catch (error) {
    return handleApiError(error);
  }
}
