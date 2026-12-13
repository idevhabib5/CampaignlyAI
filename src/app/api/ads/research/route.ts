export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";
import { canShowVerifiedWinnerBadge } from "@/lib/services/ads/score";
import { createManualResearchItem } from "@/lib/services/ads/research/manual";
import { searchMetaAdLibrary } from "@/lib/services/ads/research/meta-ad-library";
import { getExternalProviderStatus } from "@/lib/services/ads/research/external";
import { extractAdVariables } from "@/lib/services/ads/extract";
import { computeCreativeResearchScore } from "@/lib/services/ads/score";
import { ingestResearchEmbedding } from "@/lib/services/ads/retrieve";

function serializeItem(item: {
  id: string;
  userId: string;
  sourceType: string;
  externalId: string | null;
  name: string | null;
  industry: string | null;
  advertiser: string | null;
  headline: string | null;
  primaryText: string | null;
  description: string | null;
  cta: string | null;
  creativeUrl: string | null;
  sourceUrl: string | null;
  country: string | null;
  platformsJson: string | null;
  creativeFormat: string | null;
  language: string | null;
  notes: string | null;
  status: string;
  reviewedAt: Date | null;
  researchScore: number | null;
  verifiedScore: number | null;
  evidenceType: string;
  createdAt: Date;
  updatedAt: Date;
  analysis?: { variablesJson: string; model: string | null; source: string | null } | null;
  performance?: { sufficientData: boolean; spend: number | null; impressions: number | null } | null;
}) {
  let platforms: string[] = [];
  try {
    platforms = item.platformsJson ? JSON.parse(item.platformsJson) : [];
  } catch {
    platforms = [];
  }
  let variables = null;
  try {
    variables = item.analysis?.variablesJson ? JSON.parse(item.analysis.variablesJson) : null;
  } catch {
    variables = null;
  }

  return {
    ...item,
    platforms,
    variables,
    analysisSource: item.analysis?.source || null,
    verifiedWinnerBadge: canShowVerifiedWinnerBadge({
      evidenceType: item.evidenceType,
      sourceType: item.sourceType,
      verifiedScore: item.verifiedScore,
      sufficientData: item.performance?.sufficientData,
    }),
  };
}

export async function GET(req: Request) {
  try {
    const session = await requireSession();
    const { searchParams } = new URL(req.url);
    const industry = searchParams.get("industry") || undefined;
    const sourceType = searchParams.get("sourceType") || undefined;
    const status = searchParams.get("status") || undefined;
    const q = searchParams.get("q")?.trim();

    const items = await prisma.adResearchItem.findMany({
      where: {
        userId: session.id,
        ...(industry ? { industry } : {}),
        ...(sourceType ? { sourceType } : {}),
        ...(status ? { status } : { status: { not: "archived" } }),
        ...(q
          ? {
              OR: [
                { headline: { contains: q } },
                { primaryText: { contains: q } },
                { name: { contains: q } },
                { advertiser: { contains: q } },
              ],
            }
          : {}),
      },
      include: { analysis: true, performance: true },
      orderBy: { updatedAt: "desc" },
      take: 100,
    });

    return jsonOk({
      items: items.map(serializeItem),
      external: {
        foreplay: getExternalProviderStatus("foreplay"),
        minea: getExternalProviderStatus("minea"),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

const manualSchema = z.object({
  action: z.literal("manual").optional(),
  name: z.string().optional(),
  industry: z.string().optional(),
  advertiser: z.string().optional(),
  headline: z.string().min(3),
  primaryText: z.string().min(10),
  description: z.string().optional(),
  cta: z.string().optional(),
  creativeFormat: z.string().optional(),
  country: z.string().optional(),
  language: z.string().optional(),
  notes: z.string().optional(),
  platforms: z.array(z.string()).optional(),
});

const importSchema = z.object({
  action: z.literal("import"),
  externalId: z.string().min(1),
  advertiser: z.string().optional(),
  headline: z.string().min(1),
  primaryText: z.string().min(1),
  description: z.string().optional(),
  cta: z.string().optional(),
  industry: z.string().optional(),
  country: z.string().optional(),
  creativeFormat: z.string().optional(),
  platforms: z.array(z.string()).optional(),
  sourceUrl: z.string().optional(),
  sourceType: z.enum(["META_AD_LIBRARY", "MANUAL", "EXTERNAL"]).default("META_AD_LIBRARY"),
});

const searchSchema = z.object({
  action: z.literal("search"),
  query: z.string().default(""),
  industry: z.string().optional(),
  country: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const session = await requireSession();
    const { requireEntitlement } = await import("@/lib/entitlements");
    await requireEntitlement(session.id, "generate_ad");
    const body = await req.json();

    if (body.action === "search") {
      const parsed = searchSchema.parse(body);
      const result = await searchMetaAdLibrary({
        query: parsed.query,
        industry: parsed.industry,
        country: parsed.country,
      });
      return jsonOk(result);
    }

    if (body.action === "import") {
      const parsed = importSchema.parse(body);
      const existing = await prisma.adResearchItem.findFirst({
        where: {
          userId: session.id,
          sourceType: parsed.sourceType,
          externalId: parsed.externalId,
        },
      });
      if (existing) {
        return jsonError("Already imported", 409);
      }

      const extracted = await extractAdVariables({
        headline: parsed.headline,
        primaryText: parsed.primaryText,
        description: parsed.description,
        cta: parsed.cta,
        industry: parsed.industry,
        creativeFormat: parsed.creativeFormat,
      });
      const research = computeCreativeResearchScore({
        headline: parsed.headline,
        primaryText: parsed.primaryText,
        cta: parsed.cta,
        creativeFormat: parsed.creativeFormat,
        variables: extracted.variables,
      });

      const item = await prisma.adResearchItem.create({
        data: {
          userId: session.id,
          sourceType: parsed.sourceType,
          externalId: parsed.externalId,
          name: parsed.headline.slice(0, 80),
          industry: parsed.industry || extracted.variables.industry,
          advertiser: parsed.advertiser || null,
          headline: parsed.headline,
          primaryText: parsed.primaryText,
          description: parsed.description || null,
          cta: parsed.cta || "Learn More",
          sourceUrl: parsed.sourceUrl || null,
          country: parsed.country || null,
          platformsJson: JSON.stringify(parsed.platforms || []),
          creativeFormat: parsed.creativeFormat || null,
          researchScore: research.score,
          evidenceType: "public_observation",
          analysis: {
            create: {
              variablesJson: JSON.stringify(extracted.variables),
              model: extracted.model,
              source: extracted.source,
            },
          },
        },
        include: { analysis: true, performance: true },
      });
      await ingestResearchEmbedding(item.id, session.id);
      const full = await prisma.adResearchItem.findFirstOrThrow({
        where: { id: item.id },
        include: { analysis: true, performance: true },
      });
      return jsonOk({ item: serializeItem(full) });
    }

    const parsed = manualSchema.parse(body);
    const item = await createManualResearchItem({
      userId: session.id,
      ...parsed,
    });
    return jsonOk({ item: serializeItem(item) });
  } catch (error) {
    return handleApiError(error);
  }
}
