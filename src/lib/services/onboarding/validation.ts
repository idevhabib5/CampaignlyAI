/**
 * Shared onboarding field validation (client + API).
 * Soft gates while exploring; stricter only on complete (FR-087).
 */
import { INDUSTRIES } from "@/lib/utils";

const INDUSTRY_SET = new Set<string>(INDUSTRIES as unknown as string[]);

export type OnboardingField =
  | "businessName"
  | "industry"
  | "industryOther"
  | "category"
  | "targetAudience"
  | "location"
  | "services";

export type OnboardingFieldErrors = Partial<Record<OnboardingField, string>>;

export type OnboardingValidationInput = {
  /** Current wizard step being saved/advanced to (1–4). */
  step?: number;
  complete?: boolean;
  /** Require step-3 fields when advancing past audience (default false = explore). */
  requireAudienceStep?: boolean;
  businessName: string;
  industry: string;
  industryOther: string | null | undefined;
  category: string | null | undefined;
  targetAudience: string | null | undefined;
  location: string | null | undefined;
  services: string | null | undefined;
};

const FIELD_STEP: Record<OnboardingField, number> = {
  businessName: 1,
  industry: 1,
  industryOther: 1,
  category: 1,
  targetAudience: 3,
  location: 3,
  services: 3,
};

export function firstErrorStep(errors: OnboardingFieldErrors): number {
  let min = 4;
  for (const key of Object.keys(errors) as OnboardingField[]) {
    if (errors[key]) min = Math.min(min, FIELD_STEP[key]);
  }
  return min;
}

export function validateOnboardingFields(input: OnboardingValidationInput): OnboardingFieldErrors {
  const errors: OnboardingFieldErrors = {};
  const step = input.step ?? 1;
  const name = input.businessName?.trim() || "";
  const industry = input.industry?.trim() || "";
  const industryOther = input.industryOther?.trim() || "";
  const category = input.category?.trim() || "";
  const audience = input.targetAudience?.trim() || "";
  const location = input.location?.trim() || "";
  const services = input.services?.trim() || "";

  // Step 1 (and always on complete): minimal identity
  if (step >= 1 || input.complete) {
    if (!name) {
      errors.businessName = "Enter your business name";
    }
    if (!industry || !INDUSTRY_SET.has(industry)) {
      errors.industry = "Select an industry from the list";
    }
    if (industry === "Other" && !industryOther) {
      errors.industryOther = "Describe your industry (e.g. Pet grooming)";
    }
    // Category is optional while exploring; only required to finish
    if (input.complete && !category) {
      errors.category = "Add a short service category (e.g. Gym & Personal Training)";
    }
  }

  // Audience step: optional while exploring unless requireAudienceStep
  const needAudience =
    input.complete || (input.requireAudienceStep && (step >= 3 || step >= 4));
  if (needAudience) {
    if (!audience) {
      errors.targetAudience = "Who should see your ads? (e.g. Adults 25–45 nearby)";
    }
    if (!location) {
      errors.location = "Enter a city or area (search or type freely)";
    }
    if (!services) {
      errors.services = "What do you sell or offer? (short phrase is fine)";
    }
  }

  return errors;
}

export function fieldErrorsToList(errors: OnboardingFieldErrors): string[] {
  return Object.values(errors).filter(Boolean) as string[];
}
