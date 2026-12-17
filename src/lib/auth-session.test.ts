import assert from "node:assert/strict";
import { test } from "node:test";
import {
  SESSION_ABSOLUTE_SECONDS,
  SESSION_PROVISION_GRACE_MS,
  sessionCookieSecure,
  shouldDeferMissingUser,
  shouldKeepSessionWithoutUser,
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

test("shouldKeepSessionWithoutUser on Vercel keeps session after local grace", () => {
  const now = Date.UTC(2026, 0, 1, 12, 0, 0);
  // 10 minutes old — past local 2m grace, within 7d absolute
  const issued = Math.floor(now / 1000) - 10 * 60;
  assert.equal(shouldDeferMissingUser(issued, now), false);
  assert.equal(
    shouldKeepSessionWithoutUser(issued, now, { VERCEL: "1", NODE_ENV: "production" }),
    true,
  );
});

test("shouldKeepSessionWithoutUser on Vercel expires after absolute lifetime", () => {
  const now = Date.UTC(2026, 0, 1, 12, 0, 0);
  const issued = Math.floor(now / 1000) - SESSION_ABSOLUTE_SECONDS - 10;
  assert.equal(
    shouldKeepSessionWithoutUser(issued, now, { VERCEL: "1", NODE_ENV: "production" }),
    false,
  );
});

test("shouldKeepSessionWithoutUser locally matches short grace", () => {
  const now = Date.UTC(2026, 0, 1, 12, 0, 0);
  const fresh = Math.floor(now / 1000) - 30;
  const stale = Math.floor((now - SESSION_PROVISION_GRACE_MS - 1000) / 1000);
  const localEnv: NodeJS.ProcessEnv = { NODE_ENV: "development" };
  assert.equal(shouldKeepSessionWithoutUser(fresh, now, localEnv), true);
  assert.equal(shouldKeepSessionWithoutUser(stale, now, localEnv), false);
});

test("sessionCookieSecure is true on Vercel", () => {
  const previous = process.env;
  process.env = { ...previous, VERCEL: "1", NODE_ENV: "development" };
  delete process.env.COOKIE_SECURE;
  try {
    assert.equal(sessionCookieSecure(), true);
  } finally {
    process.env = previous;
  }
});
