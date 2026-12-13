import { z } from "zod";

export const SOURCE_TYPES = [
  "META_AD_LIBRARY",
  "META_INSIGHTS",
  "MANUAL",
  "EXTERNAL",
] as const;

export type SourceType = (typeof SOURCE_TYPES)[number];

export const EVIDENCE_TYPES = [
  "public_observation",
  "verified_performance",
  "ai_assessment",
  "third_party",
] as const;

export type EvidenceType = (typeof EVIDENCE_TYPES)[number];

export const FieldConfidenceSchema = z.object({
  value: z.unknown().nullable(),
  confidence: z.number().min(0).max(1).optional(),
  evidence: z.string().nullable().optional(),
});

export const ExtractedVariablesSchema = z.object({
  industry: z.string().nullable().optional(),
  subIndustry: z.string().nullable().optional(),
  productOrService: z.string().nullable().optional(),
  targetAudience: z.string().nullable().optional(),
  customerProblem: z.string().nullable().optional(),
  customerDesire: z.string().nullable().optional(),
  marketingAngle: z.string().nullable().optional(),
  hookCategory: z.string().nullable().optional(),
  hook: z.string().nullable().optional(),
  offerType: z.string().nullable().optional(),
  offer: z.string().nullable().optional(),
  cta: z.string().nullable().optional(),
  tone: z.string().nullable().optional(),
  emotionalTrigger: z.string().nullable().optional(),
  creativeFormat: z.string().nullable().optional(),
  visualStyle: z.string().nullable().optional(),
  funnelStage: z.string().nullable().optional(),
  landingIntent: z.string().nullable().optional(),
  complianceFlags: z.array(z.string()).optional(),
  notes: z.string().nullable().optional(),
  fieldEvidence: z.record(z.string(), FieldConfidenceSchema).optional(),
});

export type ExtractedVariables = z.infer<typeof ExtractedVariablesSchema>;

export type ResearchScoreBreakdown = {
  score: number;
  factors: Array<{ name: string; points: number; note: string }>;
  label: "research" | "verified";
};

export type GenerateAdBrief = {
  objective?: string;
  industry?: string;
  location?: string;
  language?: string;
  usp?: string;
  landingUrl?: string;
  ageMin?: number;
  ageMax?: number;
  gender?: string;
  templateId?: string;
  variationCount?: number;
  creativity?: number;
  primaryTextLength?: "short" | "medium" | "long";
  strategies?: string[];
};

export type StrategyRecommendation = {
  name: string;
  angle: string;
  hookType: string;
  rationale: string;
  fromResearchIds: string[];
};

export type GeneratedVariation = {
  strategyName: string;
  marketingAngle: string;
  hookType: string;
  hook: string;
  headline: string;
  primaryText: string;
  description: string;
  cta: string;
  creativeConcept: string;
  visualDirection: string;
  complianceScore: number;
  complianceStatus: "pass" | "warn" | "fail";
  complianceNotes: string;
  policyChecks: string[];
};

export type RetrieveResult = {
  researchItemId: string;
  score: number;
  headline: string | null;
  primaryText: string | null;
  industry: string | null;
  evidenceType: string;
  researchScore: number | null;
  verifiedScore: number | null;
  why: string;
  variables?: ExtractedVariables | null;
};
