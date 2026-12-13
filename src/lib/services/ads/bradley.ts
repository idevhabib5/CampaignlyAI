/**
 * Shared Bradley Filter rules used at generate-time (soft) and deploy-time (hard).
 */

const POLITICAL_RE = /\b(vote|ballot|election|political party|democrat|republican|labour party|liberal party)\b/i;
const GUARANTEE_RE = /\b(guaranteed|100%\s*results|risk[- ]free results|get rich|miracle)\b/i;
const HEALTH_CLAIM_RE = /\b(cure|treats?|diagnos(?:e|is)|fda[- ]approved|clinically proven to)\b/i;
const DISCRIMINATION_RE = /\b(only (?:whites?|blacks?|asians?)|no (?:immigrants|refugees))\b/i;
const FAKE_SCARCITY_RE = /\b(last chance ever|only \d+ left worldwide|act now or lose forever)\b/i;

export const META_POLICY_CHECKLIST = [
  "No political advertising content",
  "No discriminatory targeting language",
  "No unrealistic / guaranteed outcome claims",
  "No unverifiable medical cure claims",
  "Clear offer without deceptive scarcity",
  "Landing page promise matches ad copy",
] as const;

export type BradleyResult = {
  passed: boolean;
  status: "pass" | "warn" | "fail";
  score: number;
  notes: string[];
  policyChecks: string[];
  label: string;
};

export function runBradleyFilter(input: {
  headline: string;
  primaryText: string;
  description?: string | null;
  cta?: string | null;
  industry?: string | null;
  mode?: "generate" | "deploy";
  baseScore?: number;
}): BradleyResult {
  const mode = input.mode || "generate";
  const text = `${input.headline}\n${input.primaryText}\n${input.description || ""}\n${input.cta || ""}`;
  const notes: string[] = [];
  const policyChecks: string[] = [...META_POLICY_CHECKLIST];
  let score = input.baseScore ?? 90;
  let hardFail = false;
  let warn = false;

  if (POLITICAL_RE.test(text)) {
    hardFail = true;
    score -= 40;
    notes.push("Political content detected — excluded from Phase 1.");
  }

  if (DISCRIMINATION_RE.test(text)) {
    hardFail = true;
    score -= 40;
    notes.push("Discriminatory language detected.");
  }

  if (GUARANTEE_RE.test(text)) {
    if (mode === "deploy") hardFail = true;
    else warn = true;
    score -= 15;
    notes.push("Avoid guarantee / miracle outcome claims.");
  }

  if (HEALTH_CLAIM_RE.test(text) && /healthcare|health|beauty|fitness/i.test(input.industry || "")) {
    warn = true;
    score -= 12;
    notes.push("Health-related claim may need substantiation or softer wording.");
  }

  if (FAKE_SCARCITY_RE.test(text)) {
    warn = true;
    score -= 8;
    notes.push("Scarcity language looks exaggerated — prefer truthful limited offers.");
  }

  if (!input.headline?.trim() || !input.primaryText?.trim()) {
    hardFail = true;
    score -= 30;
    notes.push("Headline and primary text are required.");
  }

  if ((input.headline || "").length > 70) {
    warn = true;
    score -= 5;
    notes.push("Headline is long for feed placements; consider shortening.");
  }

  score = Math.max(0, Math.min(100, Math.round(score)));

  if (mode === "deploy" && score < 70) {
    hardFail = true;
    notes.push(`Compliance score ${score} is below the deploy threshold (70).`);
  }

  const status: BradleyResult["status"] = hardFail ? "fail" : warn ? "warn" : "pass";
  if (status === "pass") {
    notes.push("Bradley Filter: internal policy check passed. Meta still makes the final approval decision.");
  }

  return {
    passed: !hardFail,
    status,
    score,
    notes,
    policyChecks,
    label: "Internal check — not Meta approval",
  };
}
