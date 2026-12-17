import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hasMarketingConsent, isSupportedMarketingTemplate, normalizeImportedPhone } from "./campaign-utils";

describe("WhatsApp campaign helpers", () => {
  it("normalizes international phone numbers and rejects incomplete numbers", () => {
    assert.equal(normalizeImportedPhone("+92 (300) 123-4567"), "+923001234567");
    assert.equal(normalizeImportedPhone("0092 300 1234567"), "+923001234567");
    assert.equal(normalizeImportedPhone("0300 1234567"), "");
    assert.equal(normalizeImportedPhone("12345"), "");
  });

  it("requires affirmative marketing permission evidence and no opt-out", () => {
    const base = {
      optIn: true,
      doNotContact: false,
      status: "NEW",
      whatsAppMarketingOptInAt: new Date("2026-12-01T12:00:00Z"),
    };
    assert.equal(hasMarketingConsent(base), true);
    assert.equal(hasMarketingConsent({ ...base, whatsAppMarketingOptInAt: null }), false);
    assert.equal(hasMarketingConsent({ ...base, optIn: false }), false);
    assert.equal(hasMarketingConsent({ ...base, doNotContact: true }), false);
    assert.equal(hasMarketingConsent({ ...base, status: "DO_NOT_CONTACT" }), false);
  });

  it("accepts supported positional templates and blocks formats it cannot send safely", () => {
    assert.equal(isSupportedMarketingTemplate({ body: "Hi {{1}}, offer {{2}}", parameterCount: 2 }), true);
    assert.equal(isSupportedMarketingTemplate({ body: "A fixed offer", parameterCount: 0 }), true);
    assert.equal(isSupportedMarketingTemplate({ body: "Hi {{first_name}}", parameterCount: 0 }), false);
    assert.equal(isSupportedMarketingTemplate({ body: "Hi {{1}}", parameterCount: 1, headerFormat: "IMAGE" }), false);
    assert.equal(isSupportedMarketingTemplate({ body: "Hi {{1}}", parameterCount: 1, headerHasVariables: true }), false);
    assert.equal(isSupportedMarketingTemplate({ body: "Hi {{1}}", parameterCount: 1, unsupportedComponents: true }), false);
  });
});
