import assert from "node:assert/strict";
import { test } from "node:test";
import {
  SESSION_PROVISION_GRACE_MS,
  sessionCookieSecure,
  shouldDeferMissingUser,
} from "./auth";

test("shouldDeferMissingUser keeps fresh sessions alive", () => {
  const now = Date.UTC(2026, 0, 1, 12, 0, 0);
  const issued = Math.floor(now / 1000) - 30;
  assert.equal(shouldDeferMissingUser(issued, now), true);
});

test("shouldDeferMissingUser expires after grace window", () => {
  const now = Date.UTC(2026, 0, 1, 12, 0, 0);
  const issued = Math.floor((now - SESSION_PROVISION_GRACE_MS - 1000) / 1000);
  assert.equal(shouldDeferMissingUser(issued, now), false);
});

test("shouldDeferMissingUser rejects future clocks as non-deferred", () => {
  const now = Date.UTC(2026, 0, 1, 12, 0, 0);
  const issued = Math.floor(now / 1000) + 3600;
  assert.equal(shouldDeferMissingUser(issued, now), false);
});

test("sessionCookieSecure is true on Vercel", () => {
  const prevVercel = process.env.VERCEL;
  const prevNode = process.env.NODE_ENV;
  const prevCookie = process.env.COOKIE_SECURE;
  process.env.VERCEL = "1";
  process.env.NODE_ENV = "development";
  delete process.env.COOKIE_SECURE;
  try {
    assert.equal(sessionCookieSecure(), true);
  } finally {
    process.env.VERCEL = prevVercel;
    process.env.NODE_ENV = prevNode;
    if (prevCookie === undefined) delete process.env.COOKIE_SECURE;
    else process.env.COOKIE_SECURE = prevCookie;
  }
});
