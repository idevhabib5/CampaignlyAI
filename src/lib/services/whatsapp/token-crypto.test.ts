import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { decryptWhatsAppToken, encryptWhatsAppToken, tokenPreview } from "./token-crypto";

process.env.JWT_SECRET = process.env.JWT_SECRET || "campaignly-poc-dev-secret";

describe("whatsapp token crypto", () => {
  it("round-trips a token and rejects tampering", () => {
    const token = "EAA_test_business_token_value";
    const enc = encryptWhatsAppToken(token);
    assert.notEqual(enc, token);
    assert.equal(decryptWhatsAppToken(enc), token);
    assert.equal(decryptWhatsAppToken(enc.slice(0, -2) + "xx"), null);
    assert.equal(tokenPreview(token), "EAA_test…");
  });
});
