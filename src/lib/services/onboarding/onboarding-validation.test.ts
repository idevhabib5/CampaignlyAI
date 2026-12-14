/**
 * Onboarding validation helpers.
 * Run: npm run test:onboarding
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  fieldErrorsToList,
  firstErrorStep,
  validateOnboardingFields,
} from "./validation";

describe("onboarding validation (FR-001 / FR-003 / FR-087)", () => {
  it("allows step 1 with only a business name", () => {
    const errors = validateOnboardingFields({
      step: 1,
      businessName: "A",
      industry: "Fitness",
      industryOther: null,
      category: "",
      targetAudience: null,
      location: null,
      services: null,
    });
    assert.deepEqual(errors, {});
  });

  it("rejects Other without description on step 1", () => {
    const errors = validateOnboardingFields({
      step: 1,
      businessName: "Acme",
      industry: "Other",
      industryOther: "",
      category: "Pets",
      targetAudience: null,
      location: null,
      services: null,
    });
    assert.ok(errors.industryOther);
  });

  it("lets user advance past audience step with empty fields (explore)", () => {
    const errors = validateOnboardingFields({
      step: 3,
      businessName: "Acme Gym",
      industry: "Fitness",
      industryOther: null,
      category: "",
      targetAudience: "",
      location: "",
      services: "",
    });
    assert.deepEqual(errors, {});
  });

  it("requires audience/location/services/category to complete", () => {
    const errors = validateOnboardingFields({
      complete: true,
      businessName: "Acme Gym",
      industry: "Fitness",
      industryOther: null,
      category: "",
      targetAudience: "",
      location: "Lahore",
      services: "Personal training",
    });
    assert.ok(errors.targetAudience);
    assert.ok(errors.category);
    assert.equal(firstErrorStep(errors), 1);
  });

  it("passes a complete valid profile", () => {
    const errors = validateOnboardingFields({
      complete: true,
      businessName: "Acme Gym",
      industry: "Fitness",
      industryOther: null,
      category: "PT",
      targetAudience: "Adults 25-45",
      location: "Lahore, Pakistan",
      services: "Personal training",
    });
    assert.deepEqual(fieldErrorsToList(errors), []);
  });
});
