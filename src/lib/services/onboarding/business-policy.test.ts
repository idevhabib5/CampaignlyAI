import assert from "node:assert/strict";
import { test, before, after } from "node:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";
import { approvedHost, assertIdentityUpdate, assertSetupOpen, assertWebsiteImport, BusinessPolicyError, identityFields } from "./business-policy";
import { withBusinessState } from "./business-state";

const dir = mkdtempSync(path.join(tmpdir(), "campaignly-identity-"));
const url = "file:" + path.join(dir, "test.db").replaceAll("\\", "/");
writeFileSync(path.join(dir, "test.db"), "");
const db = new PrismaClient({ datasources: { db: { url } } });
let sequence = 0;
before(() => {
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "db", "push", "--schema", "prisma/schema.prisma", "--skip-generate"], {
    env: { ...process.env, DATABASE_URL: url }, stdio: "pipe",
  });
});
after(async () => { await db.$disconnect(); rmSync(dir, { recursive: true, force: true }); });

async function owner(complete = false, website: string | null = "https://www.example.com") {
  return db.user.create({ data: {
    email: `identity-${++sequence}@example.test`, name: "Owner", passwordHash: "test-only",
    business: { create: { businessName: "Example Studio", industry: "Fitness", website, onboardingComplete: complete } },
  } });
}
const read = (id: string) => withBusinessState(db, id, async (_tx, state) => state);

test("normalizes only equivalent hosts, retaining tenant subdomains", () => {
  assert.equal(approvedHost("HTTP://WWW.Example.com/about?q=1"), "example.com");
  assert.equal(approvedHost("tenant.example.com"), "tenant.example.com");
  for (const value of ["https://user@example.com", "https://example.com:8080", "127.0.0.1", "https://example.com."])
    assert.throws(() => approvedHost(value));
});

test("legacy completion backfills persistent identity and workspace without losing data", async () => {
  const u = await owner(true);
  await db.onboardingWorkspace.create({ data: { userId: u.id, draft: "saved-draft", reply: "saved-reply", creativeId: "saved-ad" } });
  const first = await read(u.id);
  assert.ok(first.business?.identityLockedAt);
  assert.equal(first.business.approvedWebsiteHost, "example.com");
  assert.ok(first.workspace?.confirmedAt);
  assert.equal(first.workspace.draft, "saved-draft");
  assert.equal(first.workspace.reply, "saved-reply");
  assert.equal(first.workspace.creativeId, "saved-ad");
  assert.equal((await read(u.id)).business?.identityLockedAt?.getTime(), first.business.identityLockedAt.getTime());
});

test("locked identities reject replacement, reset and unrelated website imports", async () => {
  const { business } = await read((await owner(true)).id);
  for (const input of [{ businessName: "Other Business" }, { website: "other.com" }, { website: "" }, { complete: false }, { website: "shop.example.com" }])
    assert.throws(() => assertIdentityUpdate(business, input), BusinessPolicyError);
  assert.throws(() => assertSetupOpen(business), BusinessPolicyError);
  for (const url of ["other.com/logo.png", "example.com.evil.com", "other.example.com", "https://example.com@evil.com"])
    assert.throws(() => assertWebsiteImport(business, url), BusinessPolicyError);
  assert.doesNotThrow(() => assertWebsiteImport(business, "https://example.com/logo.png"));
  assert.doesNotThrow(() => assertIdentityUpdate(business, { businessName: " Example Studio ", website: "http://example.com/about", complete: true }));
});

test("ordinary profile edits remain possible and cannot clear the lock", async () => {
  const u = await owner(true);
  await withBusinessState(db, u.id, async (tx, state) => {
    assertIdentityUpdate(state.business, {});
    await tx.businessProfile.update({ where: { userId: u.id }, data: { location: "Sydney", services: "Classes", logoUrl: "/uploads/new.png" } });
  });
  const { business } = await read(u.id);
  assert.equal(business?.location, "Sydney");
  assert.ok(business?.identityLockedAt);
});

test("drafts may change before confirmation; stale writes cannot replace the confirmed identity", async () => {
  const u = await owner();
  const stale = await read(u.id);
  assert.doesNotThrow(() => assertSetupOpen(stale.business));
  await withBusinessState(db, u.id, async (tx, state) => {
    assertSetupOpen(state.business, state.workspace?.confirmedAt);
    await tx.businessProfile.update({ where: { userId: u.id }, data: {
      businessName: "Confirmed Studio", website: "confirmed.example.com", onboardingComplete: true,
      ...identityFields("confirmed.example.com", "Confirmed Studio"),
    } });
  });
  await assert.rejects(withBusinessState(db, u.id, async (_tx, state) => {
    assertIdentityUpdate(state.business, { businessName: stale.business!.businessName, website: stale.business!.website! });
  }), BusinessPolicyError);
  assert.equal((await read(u.id)).business?.businessName, "Confirmed Studio");
});

test("concurrent confirmations have exactly one winner", async () => {
  const u = await owner();
  const confirm = (name: string) => withBusinessState(db, u.id, async (tx, state) => {
    assertSetupOpen(state.business, state.workspace?.confirmedAt);
    await tx.businessProfile.update({ where: { userId: u.id }, data: {
      businessName: name, onboardingComplete: true, ...identityFields("example.com", name),
    } });
  });
  const results = await Promise.allSettled([confirm("Business A"), confirm("Business B")]);
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
  const loser = results.find(r => r.status === "rejected");
  assert.ok(loser?.status === "rejected" && loser.reason instanceof BusinessPolicyError);
});

test("legacy inconsistent and ambiguous profiles fail closed", async () => {
  const u = await owner(false, "not a valid website");
  await db.onboardingWorkspace.create({ data: { userId: u.id, confirmedAt: new Date() } });
  const { business } = await read(u.id);
  assert.equal(business?.onboardingComplete, true);
  assert.ok(business?.identityReviewReason);
  assert.throws(() => assertWebsiteImport(business, "other.com"), BusinessPolicyError);
  assert.doesNotThrow(() => assertIdentityUpdate(business, { website: "not a valid website" }));
  const noSite = (await read((await owner(true, null)).id)).business;
  assert.throws(() => assertIdentityUpdate(noSite, { website: "other.com" }), BusinessPolicyError);
  await db.businessProfile.delete({ where: { userId: u.id } });
  await assert.rejects(read(u.id), BusinessPolicyError);
});

test("repair and enforcement are isolated to the owning account", async () => {
  const a = await owner(true), b = await owner();
  await read(a.id);
  const state = await read(b.id);
  assert.equal(state.business?.identityLockedAt, null);
  assert.doesNotThrow(() => assertSetupOpen(state.business));
});
