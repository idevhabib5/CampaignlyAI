import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  canShowVerifiedWinnerBadge,
  computeCreativeResearchScore,
  computeVerifiedPerformanceScore,
  hasSufficientVerifiedMetrics,
  VERIFIED_SCORE_THRESHOLDS,
} from "./score";
import { runBradleyFilter } from "./bradley";
import { extractVariablesRules } from "./extract";
import { cosineSimilarity, localEmbed } from "./embeddings";
import { searchAdLibraryFixtures, isAdLibraryLiveConfigured } from "./research/meta-ad-library";
import { getExternalProviderStatus } from "./research/external";
import { recommendStrategies } from "./generate";

describe("dual scoring", () => {
  it("scores structured creative research without claiming verification", () => {
    const result = computeCreativeResearchScore({
      headline: "Busy schedule? Still get stronger.",
      primaryText:
        "Our 30-day strength challenge is built for professionals. Book a free intro session this week.",
      cta: "Learn More",
      creativeFormat: "ugc",
      variables: {
        hookCategory: "urgency",
        hook: "Busy schedule?",
        offer: "Free intro",
        marketingAngle: "Transformation timeline",
        targetAudience: "Busy professionals",
      },
    });
    assert.ok(result.score >= 70);
    assert.equal(result.label, "research");
  });

  it("returns null verified score without sufficient metrics", () => {
    assert.equal(hasSufficientVerifiedMetrics({ impressions: 10, spend: 1, clicks: 2 }), false);
    assert.equal(
      computeVerifiedPerformanceScore({
        impressions: 10,
        spend: 1,
        clicks: 2,
        objective: "LEADS",
      }),
      null
    );
  });

  it("computes verified score when thresholds met", () => {
    const verified = computeVerifiedPerformanceScore({
      impressions: VERIFIED_SCORE_THRESHOLDS.minImpressions,
      spend: VERIFIED_SCORE_THRESHOLDS.minSpend,
      clicks: VERIFIED_SCORE_THRESHOLDS.minClicks,
      leads: 20,
      costPerLead: 15,
      ctr: 0.025,
      objective: "LEADS",
    });
    assert.ok(verified);
    assert.equal(verified!.label, "verified");
    assert.ok(verified!.score >= 60);
  });

  it("never shows verified winner badge for Ad Library items", () => {
    assert.equal(
      canShowVerifiedWinnerBadge({
        sourceType: "META_AD_LIBRARY",
        evidenceType: "verified_performance",
        verifiedScore: 95,
        sufficientData: true,
      }),
      false
    );
    assert.equal(
      canShowVerifiedWinnerBadge({
        sourceType: "META_INSIGHTS",
        evidenceType: "verified_performance",
        verifiedScore: 80,
        sufficientData: true,
      }),
      true
    );
  });
});

describe("bradley filter", () => {
  it("fails political content", () => {
    const result = runBradleyFilter({
      headline: "Vote for change",
      primaryText: "Support our election campaign today.",
      mode: "generate",
    });
    assert.equal(result.status, "fail");
    assert.equal(result.passed, false);
  });

  it("passes clean fitness copy", () => {
    const result = runBradleyFilter({
      headline: "Join our supportive gym community",
      primaryText: "Book a free trial week at Pulse Fit Studio. Friendly coaches. Clear plan.",
      industry: "Fitness",
      mode: "generate",
    });
    assert.equal(result.passed, true);
    assert.ok(result.status === "pass" || result.status === "warn");
  });
});

describe("extraction", () => {
  it("extracts hook and offer without inventing industry details", () => {
    const vars = extractVariablesRules({
      headline: "Free trial week — limited spots",
      primaryText: "Join Austin's most supportive gym. Free trial this week.",
      cta: "Sign Up",
      industry: "Fitness",
    });
    assert.equal(vars.industry, "Fitness");
    assert.ok(vars.hookCategory);
    assert.ok(vars.offer || vars.offerType);
  });
});

describe("embeddings", () => {
  it("produces stable cosine similarity for similar text", () => {
    const a = localEmbed("Fitness free trial gym Austin professionals");
    const b = localEmbed("Fitness free trial gym Austin professionals");
    const c = localEmbed("Restaurant tasting menu wine pairing Sydney");
    assert.ok(cosineSimilarity(a, b) > 0.99);
    assert.ok(cosineSimilarity(a, c) < cosineSimilarity(a, b));
  });
});

describe("ad library fixtures", () => {
  it("returns fixtures when credentials are absent", () => {
    assert.equal(isAdLibraryLiveConfigured(), false);
    const hits = searchAdLibraryFixtures("fitness");
    assert.ok(hits.length >= 1);
    assert.equal(hits[0].live, false);
  });
});

describe("external stubs", () => {
  it("marks Foreplay and Minea unavailable", () => {
    assert.equal(getExternalProviderStatus("foreplay").available, false);
    assert.equal(getExternalProviderStatus("minea").available, false);
  });
});

describe("strategy recommendations", () => {
  it("returns distinct strategy names", () => {
    const strategies = recommendStrategies({
      templateAngles: ["Transformation", "Community", "Offer"],
      templateHooks: ["urgency", "social_proof", "curiosity"],
      retrieved: [
        {
          researchItemId: "a",
          score: 0.9,
          headline: "A",
          primaryText: "x",
          industry: "Fitness",
          evidenceType: "public_observation",
          researchScore: 80,
          verifiedScore: null,
          why: "same industry",
          variables: { marketingAngle: "Transformation", hookCategory: "urgency" },
        },
        {
          researchItemId: "b",
          score: 0.8,
          headline: "B",
          primaryText: "y",
          industry: "Fitness",
          evidenceType: "public_observation",
          researchScore: 75,
          verifiedScore: null,
          why: "hook match",
          variables: { marketingAngle: "Community", hookCategory: "social_proof" },
        },
      ],
      count: 3,
    });
    const names = strategies.map((s) => s.name);
    assert.equal(new Set(names).size, names.length);
  });
});
