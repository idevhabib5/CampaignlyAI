/**
 * Layer 2 — SCORE + READY (conversation state).
 * Intent drives follow-up delay; cumulative score drives Ready (≥70).
 */

import { classifyInboundMessage } from "./classify";
import {
  READY_THRESHOLD,
  type Intent,
  type ScoreResult,
  type Sentiment,
} from "./types";

export function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * FR-085 ready gate (pure): score ≥ 70, not rejection, not Converted/DNC.
 */
export function isConversionReady(params: {
  leadScore: number;
  intent: Intent;
  leadStatus?: string | null;
  doNotContact?: boolean;
}): boolean {
  if (params.doNotContact) return false;
  const status = (params.leadStatus || "").toUpperCase();
  if (status === "CONVERTED" || status === "DO_NOT_CONTACT") return false;
  if (params.intent === "rejection") return false;
  return params.leadScore >= READY_THRESHOLD;
}

function buildReply(input: {
  intent: Intent;
  sentiment: Sentiment;
  readyForConversion: boolean;
}): string {
  if (input.intent === "rejection") {
    return "Understood — I’ll stop follow-ups. You’re welcome to message anytime if things change.";
  }
  if (input.readyForConversion) {
    return "Perfect — you look conversion-ready. I’ve notified the team to take over. What time works best for a quick call today?";
  }
  switch (input.intent) {
    case "purchase_ready":
      return "Great — I can help you get started. Prefer a quick call, or should I send the next steps here on WhatsApp?";
    case "pricing":
      return "Happy to share pricing. Most clients start with our starter package. Want a short breakdown here, or a 10-minute call?";
    case "scheduling":
      return "We have openings this week. Weekday evening or weekend morning — which works better?";
    case "objection":
      return "Totally fair. No pressure — would a one-line summary of options help, or should I check back in a few days?";
    case "information":
      return "Glad you asked. Quick question so I can personalize this: are you looking to start this month, or still comparing options?";
    default:
      return "Thanks for the message! Are you looking to book soon, or still exploring what’s available?";
  }
}

export function followUpDelayFor(params: {
  intent: Intent;
  readyForConversion: boolean;
}): number {
  if (params.intent === "rejection") return 0;
  if (params.readyForConversion) return 0;
  if (params.intent === "purchase_ready" || params.intent === "scheduling") return 2;
  if (params.intent === "pricing") return 4;
  if (params.intent === "objection") return 72;
  if (params.intent === "information") return 24;
  return 36; // unknown — slightly longer than default first touch
}

/**
 * Score an inbound WhatsApp message using intent + sentiment + behavioral signals.
 * FR-046 / FR-085. Optional lead gates for Ready.
 */
export function scoreInboundMessage(
  message: string,
  currentScore: number,
  options?: {
    priorMessageCount?: number;
    leadStatus?: string | null;
    doNotContact?: boolean;
  }
): ScoreResult {
  const previousScore = clampScore(currentScore);
  const classified = classifyInboundMessage(message, {
    priorMessageCount: options?.priorMessageCount,
  });

  if (!message.trim()) {
    return {
      intent: classified.intent,
      intentLabel: classified.intentLabel,
      intentConfidence: classified.intentConfidence,
      sentiment: classified.sentiment,
      sentimentScore: classified.sentimentScore,
      behavioralSignals: classified.behavioralSignals,
      leadScoreDelta: 0,
      leadScore: previousScore,
      readyForConversion: false,
      escalateToOwner: false,
      followUpDelayHours: 24,
      suggestedStatus: "CONTACTED",
      content: buildReply({
        intent: "unknown",
        sentiment: "neutral",
        readyForConversion: false,
      }),
      explanation: classified.explanation,
      scoringBreakdown: {
        base: previousScore,
        intentContribution: 0,
        sentimentContribution: 0,
        signalContribution: 0,
        previousScore,
      },
    };
  }

  const intentContribution = classified.scoreWeight;
  const sentimentContribution = Math.round(classified.sentimentScore * 0.12);
  const rawSignal = classified.behavioralSignals.reduce((sum, s) => sum + s.weight, 0);
  const signalContribution = Math.round(rawSignal * 0.35);

  // Real cumulative intent score: previous + weighted intent/sentiment/signals.
  let delta = intentContribution + sentimentContribution + signalContribution;
  if (classified.intent === "rejection") {
    delta = Math.min(delta, -25);
  }
  if (classified.intent === "purchase_ready" && classified.sentiment === "positive") {
    delta = Math.max(delta, 22);
  }
  // Ongoing threads: small engagement bump so scores move with real replies.
  const prior = options?.priorMessageCount ?? 1;
  if (prior >= 3 && classified.intent !== "rejection" && classified.intent !== "unknown") {
    delta += 2;
  }

  delta = Math.max(-40, Math.min(35, delta));
  const leadScore = clampScore(previousScore + delta);

  const readyForConversion = isConversionReady({
    leadScore,
    intent: classified.intent,
    leadStatus: options?.leadStatus,
    doNotContact: options?.doNotContact,
  });

  const escalateToOwner =
    readyForConversion ||
    classified.intent === "rejection" ||
    (leadScore >= READY_THRESHOLD && classified.intent === "purchase_ready");

  const followUpDelayHours = followUpDelayFor({
    intent: classified.intent,
    readyForConversion,
  });

  const suggestedStatus = readyForConversion
    ? "CONVERSION_READY"
    : classified.intent === "rejection"
      ? "LOST"
      : leadScore >= 55
        ? "QUALIFIED"
        : leadScore >= 25
          ? "NURTURING"
          : "CONTACTED";

  const explanation = `${classified.explanation} Score ${previousScore}→${leadScore} (Δ${delta >= 0 ? "+" : ""}${delta}: intent ${intentContribution >= 0 ? "+" : ""}${intentContribution}, sentiment ${sentimentContribution >= 0 ? "+" : ""}${sentimentContribution}, signals ${signalContribution >= 0 ? "+" : ""}${signalContribution}). Ready=${readyForConversion} (threshold ${READY_THRESHOLD}).`;

  return {
    intent: classified.intent,
    intentLabel: classified.intentLabel,
    intentConfidence: classified.intentConfidence,
    sentiment: classified.sentiment,
    sentimentScore: classified.sentimentScore,
    behavioralSignals: classified.behavioralSignals,
    leadScoreDelta: delta,
    leadScore,
    readyForConversion,
    escalateToOwner,
    followUpDelayHours,
    suggestedStatus,
    content: buildReply({
      intent: classified.intent,
      sentiment: classified.sentiment,
      readyForConversion,
    }),
    explanation,
    scoringBreakdown: {
      base: previousScore,
      intentContribution,
      sentimentContribution,
      signalContribution,
      previousScore,
    },
  };
}

export function initialOutreach(leadName: string, businessName: string, industry: string) {
  const first = leadName.split(" ")[0] || "there";
  return `Hi ${first}! Thanks for your interest in ${businessName}. I'm the assistant for our ${industry.toLowerCase()} team — happy to answer questions or help you book. What are you looking for right now?`;
}

/** Preset inbound samples for demo (covers major intents). */
export const DEMO_INBOUND_SAMPLES = [
  "Yes I'm interested, can I book a call today?",
  "What's the price for a starter package?",
  "When are you available this week?",
  "Still thinking about it, maybe later.",
  "Tell me more about what you offer.",
  "Please stop messaging me, not interested.",
];
