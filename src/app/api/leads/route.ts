export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";
import { initialOutreach } from "@/lib/services/whatsapp";

export async function GET(req: Request) {
  try {
    const session = await requireSession();
    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q")?.trim();
    const status = searchParams.get("status");
    const category = searchParams.get("category");

    const leads = await prisma.lead.findMany({
      where: {
        userId: session.id,
        ...(status ? { status } : {}),
        ...(category ? { category } : {}),
        ...(q
          ? {
              OR: [
                { name: { contains: q } },
                { email: { contains: q } },
                { phone: { contains: q } },
              ],
            }
          : {}),
      },
      include: {
        campaign: { select: { id: true, name: true } },
        conversation: {
          select: {
            id: true,
            leadScore: true,
            readyForConversion: true,
            messages: {
              orderBy: { createdAt: "desc" },
              take: 5,
              select: {
                id: true,
                direction: true,
                sender: true,
                content: true,
                createdAt: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const allForAnalytics = await prisma.lead.findMany({
      where: { userId: session.id },
      select: {
        status: true,
        campaignId: true,
        campaign: { select: { id: true, name: true } },
      },
    });

    const byCampaign = new Map<
      string,
      { campaignId: string; name: string; total: number; converted: number; ready: number }
    >();
    for (const lead of allForAnalytics) {
      const key = lead.campaignId || "none";
      const name = lead.campaign?.name || "Unassigned";
      const row = byCampaign.get(key) || {
        campaignId: key,
        name,
        total: 0,
        converted: 0,
        ready: 0,
      };
      row.total += 1;
      if (lead.status === "CONVERTED") row.converted += 1;
      if (lead.status === "CONVERSION_READY") row.ready += 1;
      byCampaign.set(key, row);
    }

    const analytics = {
      total: allForAnalytics.length,
      byStatus: allForAnalytics.reduce<Record<string, number>>((acc, l) => {
        acc[l.status] = (acc[l.status] || 0) + 1;
        return acc;
      }, {}),
      campaigns: Array.from(byCampaign.values()).map((c) => ({
        ...c,
        conversionRate: c.total ? Math.round((c.converted / c.total) * 100) : 0,
      })),
    };

    if (searchParams.get("format") === "csv") {
      const header = ["name", "phone", "email", "campaign", "status", "score", "source", "category"];
      const escape = (v: string | number | null | undefined) => {
        const s = v == null ? "" : String(v);
        return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
      };
      const rows = leads.map((l) =>
        [
          l.name,
          l.phone,
          l.email,
          l.campaign?.name || "",
          l.status,
          l.score,
          l.source,
          l.category,
        ]
          .map(escape)
          .join(",")
      );
      const csv = [header.join(","), ...rows].join("\n");
      return new Response(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="campaignly-customers-${Date.now()}.csv"`,
        },
      });
    }

    return jsonOk({ leads, analytics });
  } catch (error) {
    return handleApiError(error);
  }
}

const syncSchema = z.object({ action: z.literal("sync") });

export async function POST(req: Request) {
  try {
    const session = await requireSession();
    const body = await req.json();

    if (body.action === "sync") {
      syncSchema.parse(body);
      const campaign = await prisma.campaign.findFirst({
        where: { userId: session.id, status: "ACTIVE" },
        orderBy: { createdAt: "desc" },
      });

      const names = ["Riley Quinn", "Avery Chen", "Jamie Soto", "Cameron Diaz"];
      const pick = names[Math.floor(Math.random() * names.length)];
      const lead = await prisma.lead.create({
        data: {
          userId: session.id,
          campaignId: campaign?.id,
          name: pick,
          email: `${pick.toLowerCase().replace(" ", ".")}@email.com`,
          phone: `+1-512-555-${String(Math.floor(Math.random() * 9000) + 1000)}`,
          status: "NEW",
          score: 5,
          category: "new",
          source: "meta_lead_form",
        },
      });

      const business = await prisma.businessProfile.findUnique({ where: { userId: session.id } });
      await prisma.whatsAppConversation.create({
        data: {
          userId: session.id,
          leadId: lead.id,
          status: "AI_ACTIVE",
          messages: {
            create: {
              direction: "outbound",
              sender: "AI",
              content: initialOutreach(
                lead.name,
                business?.businessName || "our business",
                business?.industry || "Local Services"
              ),
            },
          },
        },
      });

      await prisma.notification.create({
        data: {
          userId: session.id,
          type: "lead",
          title: "New Meta lead synced",
          message: `${lead.name} was imported from Meta lead forms (mock sync).`,
          href: "/dashboard/leads",
        },
      });

      return jsonOk({ lead, message: "Lead data refreshed from Meta (mock)." });
    }

    const updateSchema = z.object({
      id: z.string(),
      status: z.string().optional(),
      category: z.string().optional(),
      notes: z.string().optional(),
    });
    const data = updateSchema.parse(body);
    const existing = await prisma.lead.findFirst({ where: { id: data.id, userId: session.id } });
    if (!existing) return jsonError("Lead not found", 404);

    const lead = await prisma.lead.update({
      where: { id: data.id },
      data: {
        status: data.status ?? existing.status,
        category: data.category ?? existing.category,
        notes: data.notes ?? existing.notes,
        lastActivityAt: new Date(),
      },
    });
    return jsonOk({ lead });
  } catch (error) {
    return handleApiError(error);
  }
}
