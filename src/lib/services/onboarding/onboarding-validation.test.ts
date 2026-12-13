/**
 * Onboarding validation helpers mirrored for unit coverage.
 * Run with brand-colors tests via npm run test:onboarding
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { INDUSTRIES } from "@/lib/utils";

const INDUSTRY_SET = new Set<string>(INDUSTRIES as unknown as string[]);

function validateStepFields(input: {
  step?: number;
  complete?: boolean;
  businessName: string;
  industry: string;
  industryOther: string | null;
  category: string | null;
  targetAudience: string | null;
  location: string | null;
  services: string | null;
}) {
  const step = input.step ?? 1;
  const errors: string[] = [];

  if (step >= 1 || input.complete) {
    if (!input.businessName.trim() || input.businessName.trim().length < 2) {
      errors.push("Business name is required (min 2 characters)");
    }
    if (!input.industry.trim() || !INDUSTRY_SET.has(input.industry)) {
      errors.push("Select a valid industry");
    }
    if (input.industry === "Other" && !input.industryOther?.trim()) {
      errors.push("Describe your industry when selecting Other");
    }
    if (!input.category?.trim()) {
      errors.push("Service category is required");
    }
  }

  if (step >= 3 || input.complete) {
    if (!input.targetAudience?.trim()) errors.push("Target audience is required");
    if (!input.location?.trim()) errors.push("Location is required");
    if (!input.services?.trim()) errors.push("Services / offer is required");
  }

  return [...new Set(errors)];
}

describe("onboarding validation (FR-001 / FR-003 / FR-087)", () => {
  it("rejects Other without description", () => {
    const errors = validateStepFields({
      step: 1,
      businessName: "Acme",
      industry: "Other",
      industryOther: "",
      category: "Pets",
      targetAudience: null,
      location: null,
      services: null,
    });
    assert.ok(errors.some((e) => /Other/i.test(e)));
  });

  it("requires audience/location/services to complete", () => {
    const errors = validateStepFields({
      complete: true,
      businessName: "Acme Gym",
      industry: "Fitness",
      industryOther: null,
      category: "PT",
      targetAudience: "",
      location: "Lahore",
      services: "Personal training",
    });
    assert.ok(errors.some((e) => /audience/i.test(e)));
  });

  it("passes a complete valid profile", () => {
    const errors = validateStepFields({
      complete: true,
      businessName: "Acme Gym",
      industry: "Fitness",
      industryOther: null,
      category: "PT",
      targetAudience: "Adults 25-45",
      location: "Lahore, Pakistan",
      services: "Personal training",
    });
    assert.deepEqual(errors, []);
  });
});
