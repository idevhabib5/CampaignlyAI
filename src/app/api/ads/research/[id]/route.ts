export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";
import { canShowVerifiedWinnerBadge } from "@/lib/services/ads/score";
import { extractAdVariables } from "@/lib/services/ads/extract";
import { computeCreativeResearchScore } from "@/lib/services/ads/score";
import { ingestResearchEmbedding } from "@/lib/services/ads/retrieve";

type Ctx = { params: Promise<{ id: string }> };

function serializeDetail(item: {
  id: string;
  sourceType: string;
  evidenceType: string;
  verifiedScore: number | null;
  analysis: { variablesJson: string; model: string | null; source: string | null; extractedAt: Date } | null;
  performance: {
    sufficientData: boolean;
    spend: number | null;
    impressions: number | null;
    clicks: number | null;
    ctr: number | null;
    leads: number | null;
    costPerLead: number | null;
    roas: number | null;
    source: string;
    syncedAt: Date;
  } | null;
  embedding: { dimensions: number; industry: string | null } | null;
  [key: string]: unknown;
}) {
  let variables = null;
  try {
    variables = item.analysis?.variablesJson ? JSON.parse(item.analysis.variablesJson) : null;
  } catch {
    variables = null;
  }
  return {
    ...item,
    variables,
    verifiedWinnerBadge: canShowVerifiedWinnerBadge({
      evidenceType: item.evidenceType,
      sourceType: item.sourceType,
      verifiedScore: item.verifiedScore,
      sufficientData: item.performance?.sufficientData,
    }),
  };
}

export async function GET(_req: Request, ctx: Ctx) {
  try {
    const session = await requireSession();
    const { id } = await ctx.params;
    const item = await prisma.adResearchItem.findFirst({
      where: { id, userId: session.id },
      include: { analysis: true, performance: true, embedding: true },
    });
    if (!item) return jsonError("Not found", 404);
    return jsonOk({ item: serializeDetail(item) });
  } catch (error) {
    return handleApiError(error);
  }
}

const patchSchema = z.object({
  action: z.enum(["archive", "restore", "review", "extract"]).optional(),
  status: z.enum(["active", "archived", "reviewed"]).optional(),
  notes: z.string().optional(),
});

export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const session = await requireSession();
    const { id } = await ctx.params;
    const body = patchSchema.parse(await req.json());
    const existing = await prisma.adResearchItem.findFirst({
      where: { id, userId: session.id },
    });
    if (!existing) return jsonError("Not found", 404);

    if (body.action === "extract") {
      const extracted = await extractAdVariables({
        headline: existing.headline,
        primaryText: existing.primaryText,
        description: existing.description,
        cta: existing.cta,
        industry: existing.industry,
        creativeFormat: existing.creativeFormat,
      });
      const research = computeCreativeResearchScore({
        headline: existing.headline,
        primaryText: existing.primaryText,
        cta: existing.cta,
        creativeFormat: existing.creativeFormat,
        variables: extracted.variables,
      });
      await prisma.adResearchAnalysis.upsert({
        where: { researchItemId: id },
        create: {
          researchItemId: id,
          variablesJson: JSON.stringify(extracted.variables),
          model: extracted.model,
          source: extracted.source,
        },
        update: {
          variablesJson: JSON.stringify(extracted.variables),
          model: extracted.model,
          source: extracted.source,
          extractedAt: new Date(),
        },
      });
      await prisma.adResearchItem.update({
        where: { id },
        data: { researchScore: research.score },
      });
      await ingestResearchEmbedding(id, session.id);
      const item = await prisma.adResearchItem.findFirstOrThrow({
        where: { id },
        include: { analysis: true, performance: true, embedding: true },
      });
      return jsonOk({ item: serializeDetail(item) });
    }

    const status =
      body.action === "archive"
        ? "archived"
        : body.action === "restore"
          ? "active"
          : body.action === "review"
            ? "reviewed"
            : body.status;

    const item = await prisma.adResearchItem.update({
      where: { id },
      data: {
        ...(status ? { status } : {}),
        ...(body.action === "review" ? { reviewedAt: new Date() } : {}),
        ...(body.notes !== undefined ? { notes: body.notes } : {}),
      },
      include: { analysis: true, performance: true, embedding: true },
    });
    return jsonOk({ item: serializeDetail(item) });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: Request, ctx: Ctx) {
  try {
    const session = await requireSession();
    const { id } = await ctx.params;
    const existing = await prisma.adResearchItem.findFirst({
      where: { id, userId: session.id },
    });
    if (!existing) return jsonError("Not found", 404);
    await prisma.adResearchItem.update({
      where: { id },
      data: { status: "archived" },
    });
    return jsonOk({ archived: true, id });
  } catch (error) {
    return handleApiError(error);
  }
}
