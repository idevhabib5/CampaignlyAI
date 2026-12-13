/**
 * Layer 1 — CLASSIFY (per inbound message).
 * Deterministic mock classifier; swap internals later without changing Score API.
 */

import {
  INTENT_LABELS,
  type BehavioralSignal,
  type ClassificationResult,
  type Intent,
  type Sentiment,
} from "./types";

const INTENT_PATTERNS: Array<{
  intent: Intent;
  label: string;
  patterns: RegExp[];
  confidence: number;
  scoreWeight: number;
}> = [
  {
    intent: "rejection",
    label: INTENT_LABELS.rejection,
    confidence: 92,
    scoreWeight: -35,
    patterns: [
      /\b(stop|unsubscribe|remove me|don't contact|do not contact|leave me alone)\b/i,
      /\b(not interested|no thanks|no thank you|never mind)\b/i,
      /\b(wrong number|don't text)\b/i,
    ],
  },
  {
    intent: "purchase_ready",
    label: INTENT_LABELS.purchase_ready,
    confidence: 90,
    scoreWeight: 28,
    patterns: [
      /\b(i('d| would)? like to (book|join|sign up|enroll|buy|purchase))\b/i,
      /\b(can i (book|join|sign up)|ready to (book|join|start|sign up))\b/i,
      /\b(let'?s (do|book) it|sign me up|i'?m in|count me in)\b/i,
      /\b(yes[,.]?\s*(i('m| am)?\s*)?(interested|ready).*(book|call|start))\b/i,
      /\b(want to (book|get started|join|sign up))\b/i,
    ],
  },
  {
    intent: "pricing",
    label: INTENT_LABELS.pricing,
    confidence: 88,
    scoreWeight: 14,
    patterns: [
      /\b(price|pricing|cost|how much|fees?|rates?|packages?)\b/i,
      /\b(what do you charge|monthly fee|starter package)\b/i,
    ],
  },
  {
    intent: "scheduling",
    label: INTENT_LABELS.scheduling,
    confidence: 86,
    scoreWeight: 16,
    patterns: [
      /\b(when (are you|is|can)|available|availability|openings?)\b/i,
      /\b(this (week|weekend)|tomorrow|tonight|schedule|appointment|slot)\b/i,
      /\b(what time|can we (talk|meet|call))\b/i,
    ],
  },
  {
    intent: "objection",
    label: INTENT_LABELS.objection,
    confidence: 80,
    scoreWeight: -8,
    patterns: [
      /\b(busy|maybe later|not sure|thinking about it|still exploring|too expensive|can'?t afford)\b/i,
      /\b(need to (think|check|ask)|call me later|not now)\b/i,
    ],
  },
  {
    intent: "information",
    label: INTENT_LABELS.information,
    confidence: 75,
    scoreWeight: 8,
    patterns: [
      /\b(tell me more|what (do you|is|are)|how does|details|info|information|options)\b/i,
      /\b(looking for|exploring|curious|interested in learning)\b/i,
    ],
  },
];

const POSITIVE_WORDS = [
  "yes",
  "yeah",
  "yep",
  "sure",
  "great",
  "awesome",
  "perfect",
  "love",
  "excited",
  "interested",
  "thanks",
  "thank you",
  "sounds good",
  "please",
];

const NEGATIVE_WORDS = [
  "no",
  "nope",
  "nah",
  "hate",
  "awful",
  "terrible",
  "annoyed",
  "spam",
  "stop",
  "never",
  "waste",
];

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function detectIntent(message: string): {
  intent: Intent;
  intentLabel: string;
  intentConfidence: number;
  scoreWeight: number;
} {
  for (const rule of INTENT_PATTERNS) {
    if (rule.patterns.some((p) => p.test(message))) {
      return {
        intent: rule.intent,
        intentLabel: rule.label,
        intentConfidence: rule.confidence,
        scoreWeight: rule.scoreWeight,
      };
    }
  }
  return {
    intent: "unknown",
    intentLabel: INTENT_LABELS.unknown,
    intentConfidence: 40,
    scoreWeight: 3,
  };
}

export function detectSentiment(message: string): {
  sentiment: Sentiment;
  sentimentScore: number;
} {
  const lower = message.toLowerCase();
  let score = 0;
  for (const w of POSITIVE_WORDS) {
    if (new RegExp(`\\b${escapeRegex(w)}\\b`, "i").test(lower)) score += 18;
  }
  for (const w of NEGATIVE_WORDS) {
    if (new RegExp(`\\b${escapeRegex(w)}\\b`, "i").test(lower)) score -= 22;
  }
  if (/\b(no problem|no worries|not a problem)\b/i.test(lower)) score += 20;

  score = Math.max(-100, Math.min(100, score));
  const sentiment: Sentiment = score >= 20 ? "positive" : score <= -20 ? "negative" : "neutral";
  return { sentiment, sentimentScore: score };
}

export function collectBehavioralSignals(
  message: string,
  intent: Intent,
  sentiment: Sentiment,
  messageCount: number
): BehavioralSignal[] {
  const signals: BehavioralSignal[] = [];
  const words = message.trim().split(/\s+/).filter(Boolean).length;

  if (intent === "purchase_ready") {
    signals.push({ id: "buy_signal", label: "Explicit booking/purchase language", weight: 20 });
  }
  if (intent === "pricing" || intent === "scheduling") {
    signals.push({ id: "commercial_enquiry", label: "Commercial enquiry (price/time)", weight: 10 });
  }
  if (intent === "rejection") {
    signals.push({ id: "opt_out", label: "Opt-out or hard rejection", weight: -25 });
  }
  if (sentiment === "positive") {
    signals.push({ id: "pos_tone", label: "Positive sentiment markers", weight: 8 });
  }
  if (sentiment === "negative") {
    signals.push({ id: "neg_tone", label: "Negative sentiment markers", weight: -10 });
  }
  if (words >= 12) {
    signals.push({ id: "detailed_reply", label: "Detailed reply (high engagement)", weight: 6 });
  } else if (words > 0 && words <= 3) {
    signals.push({ id: "short_reply", label: "Very short reply", weight: -2 });
  }
  if (/\?/.test(message)) {
    signals.push({ id: "asked_question", label: "Asked a question (active engagement)", weight: 5 });
  }
  if (messageCount >= 4) {
    signals.push({ id: "ongoing_thread", label: "Ongoing conversation thread", weight: 4 });
  }
  if (/\b(today|asap|now|immediately)\b/i.test(message)) {
    signals.push({ id: "urgency", label: "Urgency language", weight: 7 });
  }

  return signals;
}

/** FR-046: classify with explanation for audit. */
export function classifyInboundMessage(
  message: string,
  options?: { priorMessageCount?: number }
): ClassificationResult {
  const text = message.trim();
  if (!text) {
    return {
      intent: "unknown",
      intentLabel: INTENT_LABELS.unknown,
      intentConfidence: 0,
      scoreWeight: 0,
      sentiment: "neutral",
      sentimentScore: 0,
      behavioralSignals: [],
      explanation: "Insufficient evidence: empty message left unscored.",
    };
  }

  const intentHit = detectIntent(text);
  const { sentiment, sentimentScore } = detectSentiment(text);
  const behavioralSignals = collectBehavioralSignals(
    text,
    intentHit.intent,
    sentiment,
    options?.priorMessageCount ?? 1
  );

  const signalSummary =
    behavioralSignals.length > 0
      ? behavioralSignals.map((s) => s.label).join("; ")
      : "no strong behavioral signals";

  const explanation = `Intent “${intentHit.intentLabel}” (${intentHit.intentConfidence}%); sentiment ${sentiment} (${sentimentScore}); signals: ${signalSummary}.`;

  return {
    intent: intentHit.intent,
    intentLabel: intentHit.intentLabel,
    intentConfidence: intentHit.intentConfidence,
    scoreWeight: intentHit.scoreWeight,
    sentiment,
    sentimentScore,
    behavioralSignals,
    explanation,
  };
}
