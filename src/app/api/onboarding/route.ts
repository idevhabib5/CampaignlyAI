export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";
import { getOnboardingRecommendations, isLiveOnboardingAiConfigured } from "@/lib/services/ai";
import {
  fieldErrorsToList,
  validateOnboardingFields,
  type OnboardingFieldErrors,
} from "@/lib/services/onboarding/validation";

function jsonFieldError(fieldErrors: OnboardingFieldErrors) {
  const list = fieldErrorsToList(fieldErrors);
  return NextResponse.json(
    { error: list[0] || "Please fix the highlighted fields", fieldErrors },
    { status: 400 }
  );
}

const schema = z.object({
  step: z.number().int().min(1).max(5).optional(),
  businessName: z.string().min(1).optional(),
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

    // Soft gates while exploring; full FR-087 only on complete / finish
    if (data.complete || data.refreshRecommendations || typeof data.step === "number") {
      const goingBack =
        typeof data.step === "number" &&
        existing?.onboardingStep != null &&
        data.step < existing.onboardingStep &&
        !data.complete;

      if (!goingBack) {
        const fieldErrors = validateOnboardingFields({
          step: data.complete ? 4 : data.step ?? 1,
          complete: Boolean(data.complete),
          businessName,
          industry,
          industryOther,
          category,
          targetAudience,
          location,
          services,
        });
        if (fieldErrorsToList(fieldErrors).length) {
          return jsonFieldError(fieldErrors);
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
