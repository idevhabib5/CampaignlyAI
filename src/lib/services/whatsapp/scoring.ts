/**
 * Backward-compatible scoring exports.
 * Implementation lives in `./engine` (classify + score layers).
 */

export type {
  Intent,
  Sentiment,
  BehavioralSignal,
  ScoreResult as IntentScoreResult,
} from "./engine/types";

export {
  scoreInboundMessage,
  initialOutreach,
  DEMO_INBOUND_SAMPLES,
  clampScore,
  isConversionReady,
  followUpDelayFor,
} from "./engine/score";

export { classifyInboundMessage, detectIntent, detectSentiment } from "./engine/classify";

export { processScheduledFollowUps } from "./engine/pipeline";
