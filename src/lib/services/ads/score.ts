import type { ExtractedVariables, ResearchScoreBreakdown } from "./types";

/** Minimum verified metrics before a Verified Performance Score is awarded. */
export const VERIFIED_SCORE_THRESHOLDS = {
  minImpressions: 1000,
  minSpend: 20,
  minClicks: 25,
};

export type PerformanceMetricsInput = {
  objective?: string | null;
  spend?: number | null;
  impressions?: number | null;
  clicks?: number | null;
  ctr?: number | null;
  cpc?: number | null;
  leads?: number | null;
  costPerLead?: number | null;
  purchases?: number | null;
  cpa?: number | null;
  roas?: number | null;
  conversionValue?: number | null;
};

export function hasSufficientVerifiedMetrics(m: PerformanceMetricsInput): boolean {
  const impressions = m.impressions ?? 0;
  const spend = m.spend ?? 0;
  const clicks = m.clicks ?? 0;
  return (
    impressions >= VERIFIED_SCORE_THRESHOLDS.minImpressions &&
    spend >= VERIFIED_SCORE_THRESHOLDS.minSpend &&
    clicks >= VERIFIED_SCORE_THRESHOLDS.minClicks
  );
}

/**
 * Creative Research Score — structural/creative quality of an observed ad.
 * Never implies the ad was a proven Meta winner.
 */
export function computeCreativeResearchScore(input: {
  headline?: string | null;
  primaryText?: string | null;
  cta?: string | null;
  creativeFormat?: string | null;
  variables?: ExtractedVariables | null;
  complianceFlags?: string[];
}): ResearchScoreBreakdown {
  const factors: ResearchScoreBreakdown["factors"] = [];
  let score = 40;

  const headline = (input.headline || "").trim();
  const body = (input.primaryText || "").trim();
  const cta = (input.cta || "").trim();
  const vars = input.variables || {};

  if (headline.length >= 8 && headline.length <= 60) {
    score += 10;
    factors.push({ name: "headline_length", points: 10, note: "Headline length in Meta-friendly range" });
  } else if (headline.length > 0) {
    score += 4;
    factors.push({ name: "headline_present", points: 4, note: "Headline present but length suboptimal" });
  }

  if (body.length >= 40 && body.length <= 500) {
    score += 12;
    factors.push({ name: "body_structure", points: 12, note: "Primary text has usable length" });
  } else if (body.length > 0) {
    score += 5;
    factors.push({ name: "body_present", points: 5, note: "Primary text present" });
  }

  if (cta) {
    score += 8;
    factors.push({ name: "cta", points: 8, note: `CTA present (${cta})` });
  }

  if (vars.hook || vars.hookCategory) {
    score += 8;
    factors.push({ name: "hook", points: 8, note: "Clear hook / hook category extracted" });
  }

  if (vars.offer || vars.offerType) {
    score += 8;
    factors.push({ name: "offer", points: 8, note: "Offer signal present" });
  }

  if (vars.marketingAngle) {
    score += 6;
    factors.push({ name: "angle", points: 6, note: "Marketing angle identified" });
  }

  if (vars.targetAudience || vars.customerProblem) {
    score += 6;
    factors.push({ name: "audience_problem", points: 6, note: "Audience or problem framed" });
  }

  const format = input.creativeFormat || vars.creativeFormat;
  if (format) {
    score += 4;
    factors.push({ name: "format", points: 4, note: `Format: ${format}` });
  }

  const flags = [
    ...(input.complianceFlags || []),
    ...(vars.complianceFlags || []),
  ];
  if (flags.length > 0) {
    const penalty = Math.min(20, flags.length * 6);
    score -= penalty;
    factors.push({
      name: "compliance_flags",
      points: -penalty,
      note: `Compliance flags: ${flags.join(", ")}`,
    });
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  return { score, factors, label: "research" };
}

/**
 * Verified Performance Score — only when private Insights metrics meet thresholds.
 * Public Ad Library items must never receive this path with "winner" semantics.
 */
export function computeVerifiedPerformanceScore(
  metrics: PerformanceMetricsInput
): ResearchScoreBreakdown | null {
  if (!hasSufficientVerifiedMetrics(metrics)) {
    return null;
  }

  const factors: ResearchScoreBreakdown["factors"] = [];
  let score = 45;
  const objective = (metrics.objective || "LEADS").toUpperCase();

  const ctr = metrics.ctr ?? (metrics.impressions ? (metrics.clicks || 0) / metrics.impressions : 0);
  if (ctr >= 0.02) {
    score += 15;
    factors.push({ name: "ctr_strong", points: 15, note: `CTR ${(ctr * 100).toFixed(2)}%` });
  } else if (ctr >= 0.01) {
    score += 8;
    factors.push({ name: "ctr_ok", points: 8, note: `CTR ${(ctr * 100).toFixed(2)}%` });
  }

  if (objective.includes("LEAD") || objective === "LEADS") {
    const cpl = metrics.costPerLead;
    const leads = metrics.leads ?? 0;
    if (leads > 0 && cpl != null) {
      if (cpl <= 25) {
        score += 20;
        factors.push({ name: "cpl_strong", points: 20, note: `CPL ${cpl.toFixed(2)}` });
      } else if (cpl <= 50) {
        score += 12;
        factors.push({ name: "cpl_ok", points: 12, note: `CPL ${cpl.toFixed(2)}` });
      } else {
        score += 4;
        factors.push({ name: "cpl_weak", points: 4, note: `CPL ${cpl.toFixed(2)}` });
      }
    }
  }

  if (objective.includes("SALES") || objective.includes("CONVERSION") || objective === "SALES") {
    const roas = metrics.roas;
    if (roas != null) {
      if (roas >= 3) {
        score += 20;
        factors.push({ name: "roas_strong", points: 20, note: `ROAS ${roas.toFixed(2)}` });
      } else if (roas >= 1.5) {
        score += 12;
        factors.push({ name: "roas_ok", points: 12, note: `ROAS ${roas.toFixed(2)}` });
      } else {
        score += 3;
        factors.push({ name: "roas_weak", points: 3, note: `ROAS ${roas.toFixed(2)}` });
      }
    }
    if (metrics.cpa != null && metrics.cpa > 0 && metrics.cpa <= 40) {
      score += 8;
      factors.push({ name: "cpa", points: 8, note: `CPA ${metrics.cpa.toFixed(2)}` });
    }
  }

  if ((metrics.impressions || 0) >= 10000) {
    score += 8;
    factors.push({ name: "volume", points: 8, note: "Solid impression volume" });
  } else {
    score += 3;
    factors.push({ name: "volume_min", points: 3, note: "Met minimum volume thresholds" });
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  return { score, factors, label: "verified" };
}

/** Public Ad Library / third-party items never get verified-winner labeling. */
export function canShowVerifiedWinnerBadge(input: {
  evidenceType: string;
  sourceType: string;
  verifiedScore: number | null | undefined;
  sufficientData?: boolean;
}): boolean {
  if (input.sourceType === "META_AD_LIBRARY" || input.sourceType === "EXTERNAL") {
    return false;
  }
  if (input.evidenceType !== "verified_performance") return false;
  if (!input.sufficientData) return false;
  return (input.verifiedScore ?? 0) >= 70;
}
