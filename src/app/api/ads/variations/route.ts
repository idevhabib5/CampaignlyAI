export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { z } from "zod";
import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { editCreativeSchema } from "@/lib/services/ads/validation";
import { runBradleyFilter } from "@/lib/services/ads/bradley";
import { campaignMediaIssue } from "@/lib/services/render/campaign-media";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

const updateSchema = editCreativeSchema;

const compareSchema = z.object({
  action: z.literal("compare"),
  ids: z.array(z.string()).min(2).max(5),
});

const draftSchema = z.object({
  action: z.literal("send_to_campaign_draft"),
  creativeId: z.string().min(1),
  name: z.string().optional(),
  mediaAssetId: z.string().min(1).optional(),
  requestId: z.string().uuid(),
});

export async function PATCH(req: Request) {
  try {
    const session = await requireSession();
    const body = updateSchema.parse(await req.json());
    const existing = await prisma.adCreative.findFirst({
      where: { id: body.id, userId: session.id },
    });
    if (!existing) return jsonError("Creative not found", 404);
    if (existing.templateId === "photo-v1") return jsonError("Edit this version in Draft Ads.", 409);

    const business = await prisma.businessProfile.findUnique({ where: { userId: session.id } });
    const check = runBradleyFilter({ ...existing, ...body, industry: business?.industry });

    const creative = await prisma.adCreative.update({
      where: { id: body.id },
      data: {
        ...(body.headline !== undefined ? { headline: body.headline } : {}),
        ...(body.primaryText !== undefined ? { primaryText: body.primaryText } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.cta !== undefined ? { cta: body.cta } : {}),
        complianceStatus: check.status,
        complianceScore: check.score,
        complianceNotes: check.notes.join(" "),
      },
    });
    return jsonOk({ creative });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireSession();
    const body = await req.json();

    if (body.action === "compare") {
      const parsed = compareSchema.parse(body);
      const creatives = await prisma.adCreative.findMany({
        where: { userId: session.id, id: { in: parsed.ids } },
      });
      return jsonOk({
        compare: creatives.map((c) => ({
          id: c.id,
          strategyName: c.strategyName,
          headline: c.headline,
          primaryText: c.primaryText,
          cta: c.cta,
          complianceScore: c.complianceScore,
          complianceStatus: c.complianceStatus,
          marketingAngle: c.marketingAngle,
          hookType: c.hookType,
        })),
      });
    }

    if (body.action === "send_to_campaign_draft") {
      const parsed = draftSchema.parse(body);
      const creative = await prisma.adCreative.findFirst({
        where: { id: parsed.creativeId, userId: session.id },
      });
      if (!creative) return jsonError("Creative not found", 404);
      const business = await prisma.businessProfile.findUnique({ where: { userId: session.id } });
      const media = parsed.mediaAssetId ? await prisma.mediaAsset.findFirst({
        where: { id: parsed.mediaAssetId, userId: session.id },
        include: { renderedBy: { select: { userId: true, status: true } } },
      }) : null;
      if (parsed.mediaAssetId && !media) return jsonError("Selected media is unavailable. Choose another file.", 404);
      const placements = [media?.placement || "feed_square"];
      if (media) {
        const issue = campaignMediaIssue(media, session.id, business?.id || null, placements);
        if (issue) return jsonError(issue);
      }
      const id = `ad_draft_${createHash("sha256").update(`${session.id}:${parsed.requestId}`).digest("hex").slice(0, 32)}`;
      let audience: Record<string, unknown> = {};
      try { audience = JSON.parse(creative.audienceConfig || "{}"); } catch { /* Legacy copy has no brief. */ }
      const objective = typeof audience.objective === "string" && ["TRAFFIC", "AWARENESS", "SALES"].includes(audience.objective) ? audience.objective : "LEADS";
      const create = () => prisma.campaign.create({
        data: {
          id,
          userId: session.id,
          adCreativeId: creative.id,
          mediaAssetId: media?.id,
          name: parsed.name || `Draft · ${creative.headline.slice(0, 40)}`,
          objective,
          targeting: JSON.stringify({ ageMin: audience.ageMin ?? 25, ageMax: audience.ageMax ?? 45, genders: audience.gender === "all" ? [] : [audience.gender].filter(Boolean) }),
          resolvedLocation: typeof audience.location === "string" ? audience.location : null,
          placements: JSON.stringify(placements),
          status: "DRAFT",
          localStatus: "DRAFT",
          dailyBudget: 20,
        },
      });
      let campaign = await prisma.campaign.findUnique({ where: { id } });
      if (!campaign) {
        try { campaign = await create(); } catch (error) {
          if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
          campaign = await prisma.campaign.findUnique({ where: { id } });
        }
      }
      if (!campaign || campaign.userId !== session.id || campaign.adCreativeId !== creative.id || (campaign.mediaAssetId || null) !== (media?.id || null)) {
        return jsonError("This draft request has changed. Refresh and try again.", 409);
      }
      return jsonOk({ campaign });
    }

    return jsonError("Unknown action", 400);
  } catch (error) {
    return handleApiError(error);
  }
}
