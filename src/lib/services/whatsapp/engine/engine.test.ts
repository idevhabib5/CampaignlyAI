/**
 * WhatsApp nurturing engine unit tests (pure layers).
 * Run: npx tsx --test src/lib/services/whatsapp/engine/engine.test.ts
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { classifyInboundMessage } from "./classify";
import { evaluateEligibility } from "./eligibility";
import { shouldNotifyReady } from "./notify-ready";
import {
  clampScore,
  followUpDelayFor,
  isConversionReady,
  scoreInboundMessage,
} from "./score";
import { READY_THRESHOLD } from "./types";

describe("clampScore", () => {
  it("clamps to 0–100 integers", () => {
    assert.equal(clampScore(-5), 0);
    assert.equal(clampScore(150), 100);
    assert.equal(clampScore(69.6), 70);
    assert.equal(clampScore(Number.NaN), 0);
  });
});

describe("classifyInboundMessage", () => {
  it("labels every inbound with confidence + explanation", () => {
    const c = classifyInboundMessage("What's the price for a starter package?");
    assert.equal(c.intent, "pricing");
    assert.ok(c.intentConfidence > 0);
    assert.ok(c.explanation.includes("Intent"));
  });

  it("marks empty message as insufficient evidence", () => {
    const c = classifyInboundMessage("   ");
    assert.equal(c.intent, "unknown");
    assert.equal(c.intentConfidence, 0);
    assert.match(c.explanation, /Insufficient evidence/i);
  });

  it("detects rejection / opt-out", () => {
    const c = classifyInboundMessage("Please stop messaging me, not interested.");
    assert.equal(c.intent, "rejection");
  });
});

describe("score + ready threshold (FR-085)", () => {
  it("69 stays not-ready; 70 becomes ready", () => {
    // Force near-boundary with purchase-ready from a known high baseline
    const at69 = scoreInboundMessage("ok", 69, { priorMessageCount: 1 });
    // "ok" is weak; set score directly via clamp path:
    assert.equal(isConversionReady({ leadScore: 69, intent: "information" }), false);
    assert.equal(isConversionReady({ leadScore: 70, intent: "information" }), true);
    assert.equal(at69.leadScore >= 0 && at69.leadScore <= 100, true);
  });

  it("ready is false for rejection even at high score", () => {
    assert.equal(
      isConversionReady({ leadScore: 95, intent: "rejection" }),
      false
    );
  });

  it("ready is false for Converted / DNC", () => {
    assert.equal(
      isConversionReady({
        leadScore: 90,
        intent: "purchase_ready",
        leadStatus: "CONVERTED",
      }),
      false
    );
    assert.equal(
      isConversionReady({
        leadScore: 90,
        intent: "purchase_ready",
        doNotContact: true,
      }),
      false
    );
  });

  it("purchase-ready message can push score across threshold", () => {
    const scored = scoreInboundMessage(
      "Yes I'm interested, can I book a call today?",
      55,
      { priorMessageCount: 3 }
    );
    assert.equal(scored.intent, "purchase_ready");
    assert.ok(scored.leadScore >= READY_THRESHOLD);
    assert.equal(scored.readyForConversion, true);
    assert.equal(scored.followUpDelayHours, 0);
    assert.ok(scored.explanation.includes("Ready=true"));
  });

  it("computes a real cumulative score with breakdown parts", () => {
    const first = scoreInboundMessage("What's the price for a starter package?", 0, {
      priorMessageCount: 1,
    });
    assert.equal(first.intent, "pricing");
    assert.ok(first.leadScore > 0);
    assert.equal(first.scoringBreakdown.base, 0);
    assert.ok(first.scoringBreakdown.intentContribution > 0);
    assert.equal(first.leadScore, clampScore(0 + first.leadScoreDelta));

    const second = scoreInboundMessage(
      "Yes I'm interested, can I book a call today?",
      first.leadScore,
      { priorMessageCount: 3 }
    );
    assert.ok(second.leadScore > first.leadScore);
    assert.equal(second.scoringBreakdown.previousScore, first.leadScore);
    assert.equal(
      second.leadScore,
      clampScore(first.leadScore + second.leadScoreDelta)
    );
  });

  it("rejection stops follow-ups and is not ready", () => {
    const scored = scoreInboundMessage("Please stop messaging me, not interested.", 80);
    assert.equal(scored.intent, "rejection");
    assert.equal(scored.readyForConversion, false);
    assert.equal(scored.followUpDelayHours, 0);
    assert.equal(scored.suggestedStatus, "LOST");
  });
});

describe("followUpDelayFor", () => {
  it("uses intent-driven delays", () => {
    assert.equal(followUpDelayFor({ intent: "objection", readyForConversion: false }), 72);
    assert.equal(followUpDelayFor({ intent: "pricing", readyForConversion: false }), 4);
    assert.equal(followUpDelayFor({ intent: "scheduling", readyForConversion: false }), 2);
    assert.equal(followUpDelayFor({ intent: "information", readyForConversion: true }), 0);
  });
});

describe("shouldNotifyReady (idempotent)", () => {
  it("notifies once only when ready and not yet notified", () => {
    assert.equal(
      shouldNotifyReady({
        readyForConversion: true,
        readyNotifiedAt: null,
        doNotContact: false,
        leadStatus: "NURTURING",
      }),
      true
    );
    assert.equal(
      shouldNotifyReady({
        readyForConversion: true,
        readyNotifiedAt: new Date().toISOString(),
        doNotContact: false,
        leadStatus: "CONVERSION_READY",
      }),
      false
    );
    assert.equal(
      shouldNotifyReady({
        readyForConversion: false,
        readyNotifiedAt: null,
        doNotContact: false,
        leadStatus: "NURTURING",
      }),
      false
    );
  });
});

describe("evaluateEligibility", () => {
  const base = {
    connectionStatus: "CONNECTED",
    subscriptionStatus: "ACTIVE",
    leadDoNotContact: false,
    leadStatus: "NURTURING",
    leadOptIn: true,
    conversationOptOutAt: null,
    conversationStatus: "AI_ACTIVE",
    serviceWindowExpiresAt: new Date(Date.now() + 3600000),
    templatesConfigured: true,
    liveCloud: false,
  };

  it("allows AI send when all gates pass and window open", () => {
    const r = evaluateEligibility(base);
    assert.equal(r.ok, true);
    assert.equal(r.windowOpen, true);
    assert.equal(r.useTemplate, false);
  });

  it("blocks on owner takeover", () => {
    const r = evaluateEligibility({ ...base, conversationStatus: "MANUAL" });
    assert.equal(r.ok, false);
    assert.equal(r.reason, "owner_takeover");
  });

  it("blocks on opt-out / DNC / disconnected / entitlement", () => {
    assert.equal(evaluateEligibility({ ...base, leadOptIn: false }).reason, "opt_out");
    assert.equal(
      evaluateEligibility({ ...base, leadDoNotContact: true }).reason,
      "do_not_contact"
    );
    assert.equal(
      evaluateEligibility({ ...base, connectionStatus: "DISCONNECTED" }).reason,
      "whatsapp_not_connected"
    );
    assert.equal(
      evaluateEligibility({ ...base, subscriptionStatus: "PAST_DUE" }).reason,
      "entitlement_blocked"
    );
  });

  it("holds outside window when live and no template", () => {
    const r = evaluateEligibility({
      ...base,
      serviceWindowExpiresAt: new Date(Date.now() - 1000),
      liveCloud: true,
      templatesConfigured: false,
    });
    assert.equal(r.ok, false);
    assert.equal(r.reason, "template_not_configured");
    assert.equal(r.useTemplate, true);
  });
});
