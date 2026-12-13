/**
 * WhatsApp nurturing engine types (M06).
 * Classify (intent) and Score (0–100 → Ready) stay separate layers.
 */

export type Intent =
  | "purchase_ready"
  | "pricing"
  | "scheduling"
  | "information"
  | "objection"
  | "rejection"
  | "unknown";

export type Sentiment = "positive" | "neutral" | "negative";

export type BehavioralSignal = {
  id: string;
  label: string;
  weight: number;
};

export type ClassificationResult = {
  intent: Intent;
  intentLabel: string;
  intentConfidence: number;
  scoreWeight: number;
  sentiment: Sentiment;
  sentimentScore: number;
  behavioralSignals: BehavioralSignal[];
  explanation: string;
};

export type ScoreResult = {
  intent: Intent;
  intentLabel: string;
  intentConfidence: number;
  sentiment: Sentiment;
  sentimentScore: number;
  behavioralSignals: BehavioralSignal[];
  leadScoreDelta: number;
  leadScore: number;
  readyForConversion: boolean;
  escalateToOwner: boolean;
  followUpDelayHours: number;
  suggestedStatus: string;
  content: string;
  explanation: string;
  scoringBreakdown: {
    base: number;
    intentContribution: number;
    sentimentContribution: number;
    signalContribution: number;
    previousScore: number;
  };
};

/** Snapshot used by pure eligibility (no DB). */
export type EligibilitySnapshot = {
  connectionStatus: string | null;
  subscriptionStatus: string | null;
  leadDoNotContact: boolean;
  leadStatus: string;
  leadOptIn: boolean;
  conversationOptOutAt: Date | string | null;
  conversationStatus: string;
  serviceWindowExpiresAt: Date | string | null;
  templatesConfigured: boolean;
  liveCloud: boolean;
  now?: Date;
};

export type EligibilityResult = {
  ok: boolean;
  reason?: string;
  useTemplate: boolean;
  windowOpen: boolean;
};

export const READY_THRESHOLD = 70;
export const MAX_NURTURE_ATTEMPTS = 3;
export const SERVICE_WINDOW_MS = 24 * 60 * 60 * 1000;

export const INTENT_LABELS: Record<Intent, string> = {
  purchase_ready: "Purchase / book intent",
  pricing: "Pricing enquiry",
  scheduling: "Scheduling / availability",
  information: "Information seeking",
  objection: "Objection / hesitation",
  rejection: "Rejection / opt-out",
  unknown: "Unclear intent",
};
