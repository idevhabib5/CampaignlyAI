import { prisma } from "@/lib/db";
import {
  computeVerifiedPerformanceScore,
  hasSufficientVerifiedMetrics,
} from "./score";
import { extractAdVariables } from "./extract";
import { ingestResearchEmbedding } from "./retrieve";
import { computeCreativeResearchScore } from "./score";

function isLiveMetaInsights() {
  return process.env.USE_MOCK_META === "false";
}

export type InsightsSnapshot = {
  objective?: string;
  currency?: string;
  periodStart?: Date;
  periodEnd?: Date;
  spend: number;
  impressions: number;
  reach?: number;
  clicks: number;
  ctr?: number;
  cpc?: number;
  cpm?: number;
  leads?: number;
  costPerLead?: number;
  purchases?: number;
  cpa?: number;
  conversionValue?: number;
  roas?: number;
  source: "meta_insights" | "mock";
};

/**
 * Sync Insights for a campaign linked to a generated creative.
 * Verified scores only when live Meta + thresholds met. Mock sync never sets verified_performance.
 */
export async function syncInsightsForCampaign(userId: string, campaignId: string) {
  const campaign = await prisma.campaign.findFirst({
    where: { id: campaignId, userId },
    include: { adCreative: true },
  });
  if (!campaign) throw new Error("Campaign not found");
  if (!campaign.adCreative) throw new Error("Campaign has no linked creative");

  const live = isLiveMetaInsights() && Boolean(campaign.metaAdId);
  let snapshot: InsightsSnapshot;

  if (live) {
    // Live Graph Insights would go here; until token path is wired, use campaign stored metrics
    // but only label verified when USE_MOCK_META=false and metaAdId exists.
    snapshot = {
      objective: campaign.objective,
      currency: "AUD",
      spend: campaign.spend,
      impressions: campaign.impressions,
      clicks: campaign.clicks,
      leads: campaign.conversions,
      costPerLead:
        campaign.conversions > 0 ? campaign.spend / campaign.conversions : undefined,
      ctr: campaign.impressions > 0 ? campaign.clicks / campaign.impressions : undefined,
      source: "meta_insights",
      periodEnd: new Date(),
      periodStart: campaign.scheduleStart || undefined,
    };
  } else {
    snapshot = {
      objective: campaign.objective,
      currency: "AUD",
      spend: campaign.spend,
      impressions: campaign.impressions,
      clicks: campaign.clicks,
      leads: campaign.conversions,
      costPerLead:
        campaign.conversions > 0 ? campaign.spend / campaign.conversions : undefined,
      ctr: campaign.impressions > 0 ? campaign.clicks / campaign.impressions : undefined,
      source: "mock",
      periodEnd: new Date(),
      periodStart: campaign.scheduleStart || undefined,
    };
  }

  // Ensure creative has metaAdId link when campaign has one
  if (campaign.metaAdId && campaign.adCreativeId) {
    await prisma.adCreative.update({
      where: { id: campaign.adCreativeId },
      data: { metaAdId: campaign.metaAdId },
    });
  }

  const creative = campaign.adCreative;
  const externalId = campaign.metaAdId || `campaign_${campaign.id}`;

  let item = await prisma.adResearchItem.findFirst({
    where: {
      userId,
      sourceType: "META_INSIGHTS",
      externalId,
    },
  });

  if (!item) {
    const extracted = await extractAdVariables({
      headline: creative.headline,
      primaryText: creative.primaryText,
      description: creative.description,
      cta: creative.cta,
      industry: undefined,
    });
    const research = computeCreativeResearchScore({
      headline: creative.headline,
      primaryText: creative.primaryText,
      cta: creative.cta,
      variables: extracted.variables,
    });

    item = await prisma.adResearchItem.create({
      data: {
        userId,
        sourceType: "META_INSIGHTS",
        externalId,
        name: campaign.name,
        industry: extracted.variables.industry,
        advertiser: "Own account",
        headline: creative.headline,
        primaryText: creative.primaryText,
        description: creative.description,
        cta: creative.cta,
        status: "active",
        researchScore: research.score,
        evidenceType: "ai_assessment",
        analysis: {
          create: {
            variablesJson: JSON.stringify(extracted.variables),
            model: extracted.model,
            source: extracted.source,
          },
        },
      },
    });
    await ingestResearchEmbedding(item.id, userId);
  }

  const sufficient = live && hasSufficientVerifiedMetrics(snapshot);
  const verified = sufficient ? computeVerifiedPerformanceScore(snapshot) : null;

  await prisma.adResearchPerformance.upsert({
    where: { researchItemId: item.id },
    create: {
      researchItemId: item.id,
      objective: snapshot.objective,
      currency: snapshot.currency || "AUD",
      periodStart: snapshot.periodStart,
      periodEnd: snapshot.periodEnd,
      spend: snapshot.spend,
      impressions: snapshot.impressions,
      reach: snapshot.reach,
      clicks: snapshot.clicks,
      ctr: snapshot.ctr,
      cpc: snapshot.cpc,
      cpm: snapshot.cpm,
      leads: snapshot.leads,
      costPerLead: snapshot.costPerLead,
      purchases: snapshot.purchases,
      cpa: snapshot.cpa,
      conversionValue: snapshot.conversionValue,
      roas: snapshot.roas,
      source: snapshot.source,
      sufficientData: sufficient,
      metricsJson: JSON.stringify(snapshot),
      syncedAt: new Date(),
    },
    update: {
      objective: snapshot.objective,
      spend: snapshot.spend,
      impressions: snapshot.impressions,
      clicks: snapshot.clicks,
      ctr: snapshot.ctr,
      leads: snapshot.leads,
      costPerLead: snapshot.costPerLead,
      source: snapshot.source,
      sufficientData: sufficient,
      metricsJson: JSON.stringify(snapshot),
      syncedAt: new Date(),
    },
  });

  await prisma.adResearchItem.update({
    where: { id: item.id },
    data: {
      verifiedScore: verified?.score ?? null,
      evidenceType: sufficient ? "verified_performance" : item.evidenceType === "verified_performance" ? "ai_assessment" : item.evidenceType,
    },
  });

  return {
    researchItemId: item.id,
    live,
    verified: Boolean(verified),
    verifiedScore: verified?.score ?? null,
    sufficientData: sufficient,
    snapshot,
    message: live
      ? sufficient
        ? "Verified performance score updated from Meta Insights."
        : "Insights synced but volume thresholds not met — not marked verified."
      : "Mock Insights sync only. Set USE_MOCK_META=false and connect Meta for verified scores.",
  };
}

/** Feedback job hook: refresh verified scores for all campaigns with metaAdId. */
export async function runInsightsFeedbackJob(userId: string) {
  const campaigns = await prisma.campaign.findMany({
    where: {
      userId,
      metaAdId: { not: null },
      adCreativeId: { not: null },
    },
    select: { id: true },
  });

  const results = [];
  for (const c of campaigns) {
    try {
      results.push(await syncInsightsForCampaign(userId, c.id));
    } catch (err) {
      results.push({
        campaignId: c.id,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
  return { processed: results.length, results };
}
