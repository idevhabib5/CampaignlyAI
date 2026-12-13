import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatCurrency, formatNumber } from "@/lib/utils";
import { PageHeader, StatCard, StatusBadge } from "@/components/ui";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  const [campaigns, allCampaigns, leadCount, readyCount, activeCampaigns, creatives] =
    await Promise.all([
      prisma.campaign.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
      prisma.campaign.findMany({
        where: { userId: user.id },
        select: { impressions: true, clicks: true, spend: true },
      }),
      prisma.lead.count({ where: { userId: user.id } }),
      prisma.whatsAppConversation.count({
        where: { userId: user.id, readyForConversion: true },
      }),
      prisma.campaign.count({ where: { userId: user.id, status: "ACTIVE" } }),
      prisma.adCreative.count({ where: { userId: user.id } }),
    ]);

  const fullTotals = allCampaigns.reduce(
    (acc, c) => {
      acc.impressions += c.impressions;
      acc.clicks += c.clicks;
      acc.spend += c.spend;
      return acc;
    },
    { impressions: 0, clicks: 0, spend: 0 }
  );

  return (
    <div>
      <PageHeader
        title="Overview"
        actions={
          readyCount > 0 ? (
            <Link href="/dashboard/whatsapp" className="btn-primary">
              Review {readyCount} ready lead{readyCount > 1 ? "s" : ""}
            </Link>
          ) : (
            <Link href="/dashboard/ads" className="btn-primary">
              Generate ad
            </Link>
          )
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Impressions" value={formatNumber(fullTotals.impressions)} />
        <StatCard label="Clicks" value={formatNumber(fullTotals.clicks)} />
        <StatCard
          label="Leads"
          value={leadCount}
          hint={activeCampaigns ? `${activeCampaigns} active` : undefined}
        />
        <StatCard
          label="Spend"
          value={formatCurrency(fullTotals.spend)}
          hint={creatives ? `${creatives} ads` : undefined}
        />
      </div>

      <div className="card mt-6">
        <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4">
          <h2 className="font-semibold text-teal-950">Recent campaigns</h2>
          <Link
            href="/dashboard/campaigns"
            className="text-xs font-semibold text-teal-700 hover:underline"
          >
            View all
          </Link>
        </div>
        <div className="divide-y divide-[var(--line)]">
          {campaigns.length === 0 && (
            <div className="px-5 py-8 text-sm text-slate-500">
              No campaigns yet.{" "}
              <Link href="/dashboard/ads" className="font-semibold text-teal-700">
                Generate an ad
              </Link>{" "}
              to get started.
            </div>
          )}
          {campaigns.map((c) => (
            <div key={c.id} className="flex items-center justify-between gap-3 px-5 py-3">
              <div className="min-w-0">
                <div className="truncate font-medium text-slate-900">{c.name}</div>
                <div className="text-xs text-slate-500">
                  {formatNumber(c.impressions)} impr · {formatNumber(c.clicks)} clicks ·{" "}
                  {formatCurrency(c.spend)}
                </div>
              </div>
              <StatusBadge status={c.status} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
