import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getEntitlement } from "@/lib/entitlements";
import { formatCurrency, formatNumber } from "@/lib/utils";
import { PageHeader, StatCard, StatusBadge } from "@/components/ui";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  const [
    campaigns,
    allCampaigns,
    leadCount,
    readyCount,
    activeCampaigns,
    creatives,
    meta,
    whatsapp,
    alerts,
    entitlement,
    setup,
  ] = await Promise.all([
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
    prisma.metaConnection.findUnique({ where: { userId: user.id } }),
    prisma.whatsAppConnection.findUnique({ where: { userId: user.id } }),
    prisma.notification.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    getEntitlement(user.id),
    prisma.onboardingWorkspace.findUnique({ where: { userId: user.id }, select: { confirmedAt: true, creativeId: true } }),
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

  const isEmptyTenant =
    campaigns.length === 0 && leadCount === 0 && creatives === 0 && alerts.length === 0;
  const metaConnected = meta?.status === "CONNECTED";
  const waConnected = whatsapp?.status === "CONNECTED";

  return (
    <div>
      <PageHeader
        title="Overview"
        description={`Plan ${entitlement.plan} · ${entitlement.status}${
          entitlement.readOnly ? " (read-only)" : ""
        }`}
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

      {setup?.confirmedAt && (
        <section className="card mb-6 flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <h2 className="font-semibold text-teal-950">Your marketing workspace</h2>
            <p className="mt-1 text-sm text-slate-600">Review your business profile, complimentary ad and sample WhatsApp reply.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/onboarding#draft" className="btn-secondary">{setup.creativeId ? "View draft" : "Review ad setup"}</Link>
            <Link href="/onboarding#preview" className="btn-secondary">WhatsApp preview</Link>
          </div>
        </section>
      )}
      {isEmptyTenant && !setup?.confirmedAt && (
        <div className="mb-6 rounded-xl border border-dashed border-teal-200 bg-teal-50/60 px-5 py-6">
          <h2 className="font-semibold text-teal-950">Welcome — your workspace is ready</h2>
          <p className="mt-1 text-sm text-slate-600">
            Complete onboarding touches, connect channels, then generate your first ad.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {!user.business?.onboardingComplete && (
              <Link href="/onboarding" className="btn-primary">
                Finish onboarding
              </Link>
            )}
            <Link href="/dashboard/ads" className="btn-secondary">
              Create an ad
            </Link>
            <Link href="/dashboard/whatsapp" className="btn-secondary">
              Set up WhatsApp
            </Link>
            <Link href="/dashboard/meta" className="btn-secondary">
              Connect Meta
            </Link>
          </div>
        </div>
      )}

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

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <div className="card p-5">
          <h2 className="font-semibold text-teal-950">Subscription</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Plan</dt>
              <dd className="font-medium">{entitlement.plan}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Status</dt>
              <dd>
                <StatusBadge status={entitlement.status} />
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500">Access</dt>
              <dd className="font-medium">
                {entitlement.readOnly ? "Read-only" : "Full"}
              </dd>
            </div>
          </dl>
          <Link
            href="/dashboard/billing"
            className="mt-4 inline-block text-xs font-semibold text-teal-700 hover:underline"
          >
            Manage billing
          </Link>
        </div>

        <div className="card p-5">
          <h2 className="font-semibold text-teal-950">Connections</h2>
          <ul className="mt-3 space-y-3 text-sm">
            <li className="flex items-center justify-between gap-2">
              <span className="text-slate-600">Meta Ads</span>
              <span className="flex items-center gap-2">
                <StatusBadge status={meta?.status || "DISCONNECTED"} />
                <Link
                  href="/dashboard/meta"
                  className="text-xs font-semibold text-teal-700 hover:underline"
                >
                  {metaConnected ? "Manage" : "Connect"}
                </Link>
              </span>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span className="text-slate-600">WhatsApp</span>
              <span className="flex items-center gap-2">
                <StatusBadge status={whatsapp?.status || "DISCONNECTED"} />
                <Link
                  href="/dashboard/whatsapp"
                  className="text-xs font-semibold text-teal-700 hover:underline"
                >
                  {waConnected ? "Open inbox" : "Connect"}
                </Link>
              </span>
            </li>
          </ul>
          {!metaConnected && !waConnected && (
            <p className="mt-3 text-xs text-slate-500">
              Connect Meta and WhatsApp to publish ads and nurture leads.
            </p>
          )}
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-teal-950">Recent alerts</h2>
            <Link
              href="/dashboard/notifications"
              className="text-xs font-semibold text-teal-700 hover:underline"
            >
              View all
            </Link>
          </div>
          <div className="mt-3 divide-y divide-[var(--line)]">
            {alerts.length === 0 ? (
              <p className="py-2 text-sm text-slate-500">No alerts yet.</p>
            ) : (
              alerts.map((n) => (
                <div key={n.id} className="py-2">
                  <div className="text-sm font-medium text-slate-900">{n.title}</div>
                  <div className="text-xs text-slate-500 line-clamp-2">{n.message}</div>
                </div>
              ))
            )}
          </div>
        </div>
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
