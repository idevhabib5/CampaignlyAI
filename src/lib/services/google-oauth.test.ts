import assert from "node:assert/strict";
import { test } from "node:test";
import {
  oauthStateMatches,
  resolveGoogleRedirectUri,
  resolveRequestOrigin,
} from "./google-oauth";

function req(url: string, headers: Record<string, string> = {}) {
  return new Request(url, { headers });
}

test("resolveRequestOrigin uses x-forwarded-host and proto", () => {
  const origin = resolveRequestOrigin(
    req("http://127.0.0.1:3000/api/auth/google", {
      "x-forwarded-host": "campaignlyai.ihabib.tech",
      "x-forwarded-proto": "https",
    }),
  );
  assert.equal(origin, "https://campaignlyai.ihabib.tech");
});

test("resolveRequestOrigin falls back to request URL origin", () => {
  const origin = resolveRequestOrigin(req("http://localhost:3000/api/auth/google"));
  assert.equal(origin, "http://localhost:3000");
});

test("resolveGoogleRedirectUri uses request origin when env host mismatches", () => {
  const prevRedirect = process.env.GOOGLE_REDIRECT_URI;
  const prevApp = process.env.NEXT_PUBLIC_APP_URL;
  process.env.GOOGLE_REDIRECT_URI = "https://campaignlyai.ihabib.tech/api/auth/google/callback";
  process.env.NEXT_PUBLIC_APP_URL = "https://campaignlyai.ihabib.tech";
  try {
    const uri = resolveGoogleRedirectUri(req("http://localhost:3000/api/auth/google"));
    assert.equal(uri, "http://localhost:3000/api/auth/google/callback");
  } finally {
    process.env.GOOGLE_REDIRECT_URI = prevRedirect;
    process.env.NEXT_PUBLIC_APP_URL = prevApp;
  }
});

test("resolveGoogleRedirectUri keeps configured URI when hosts match", () => {
  const prevRedirect = process.env.GOOGLE_REDIRECT_URI;
  const prevApp = process.env.NEXT_PUBLIC_APP_URL;
  process.env.GOOGLE_REDIRECT_URI = "https://campaignlyai.ihabib.tech/api/auth/google/callback";
  process.env.NEXT_PUBLIC_APP_URL = "https://campaignlyai.ihabib.tech";
  try {
    const uri = resolveGoogleRedirectUri(
      req("https://campaignlyai.ihabib.tech/api/auth/google", {
        "x-forwarded-host": "campaignlyai.ihabib.tech",
        "x-forwarded-proto": "https",
      }),
    );
    assert.equal(uri, "https://campaignlyai.ihabib.tech/api/auth/google/callback");
  } finally {
    process.env.GOOGLE_REDIRECT_URI = prevRedirect;
    process.env.NEXT_PUBLIC_APP_URL = prevApp;
  }
});

test("oauthStateMatches accepts equal values", () => {
  assert.equal(oauthStateMatches("abc123", "abc123"), true);
});

test("oauthStateMatches rejects mismatch, missing, or length difference", () => {
  assert.equal(oauthStateMatches("abc123", "abc124"), false);
  assert.equal(oauthStateMatches("abc", "abcd"), false);
  assert.equal(oauthStateMatches(undefined, "abc"), false);
  assert.equal(oauthStateMatches("abc", null), false);
  assert.equal(oauthStateMatches("", "abc"), false);
});
