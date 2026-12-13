export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

const updateSchema = z.object({
  id: z.string().min(1),
  headline: z.string().optional(),
  primaryText: z.string().optional(),
  description: z.string().nullable().optional(),
  cta: z.string().optional(),
  status: z.string().optional(),
});

const compareSchema = z.object({
  action: z.literal("compare"),
  ids: z.array(z.string()).min(2).max(5),
});

const draftSchema = z.object({
  action: z.literal("send_to_campaign_draft"),
  creativeId: z.string().min(1),
  name: z.string().optional(),
});

export async function PATCH(req: Request) {
  try {
    const session = await requireSession();
    const body = updateSchema.parse(await req.json());
    const existing = await prisma.adCreative.findFirst({
      where: { id: body.id, userId: session.id },
    });
    if (!existing) return jsonError("Creative not found", 404);

    const creative = await prisma.adCreative.update({
      where: { id: body.id },
      data: {
        ...(body.headline !== undefined ? { headline: body.headline } : {}),
        ...(body.primaryText !== undefined ? { primaryText: body.primaryText } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.cta !== undefined ? { cta: body.cta } : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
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

      const campaign = await prisma.campaign.create({
        data: {
          userId: session.id,
          adCreativeId: creative.id,
          name: parsed.name || `Draft · ${creative.headline.slice(0, 40)}`,
          objective: "LEADS",
          status: "DRAFT",
          localStatus: "DRAFT",
          dailyBudget: 20,
        },
      });
      return jsonOk({ campaign });
    }

    return jsonError("Unknown action", 400);
  } catch (error) {
    return handleApiError(error);
  }
}
