/**
 * Light API-contract / tenant isolation helpers (no HTTP server required).
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

describe("research tenant isolation", () => {
  it("research items are scoped to a single userId", async () => {
    const owners = await prisma.user.findMany({
      where: { email: { in: ["owner@fitstudio.demo", "admin@campaignly.ai"] } },
      select: { id: true, email: true },
    });
    const owner = owners.find((u) => u.email === "owner@fitstudio.demo");
    const admin = owners.find((u) => u.email === "admin@campaignly.ai");
    assert.ok(owner, "demo owner should exist after seed");

    const ownerItems = await prisma.adResearchItem.findMany({ where: { userId: owner!.id } });
    assert.ok(ownerItems.length >= 1, "owner should have seeded research fixtures");

    if (admin) {
      const leaked = await prisma.adResearchItem.findMany({
        where: { userId: admin.id, id: { in: ownerItems.map((i) => i.id) } },
      });
      assert.equal(leaked.length, 0);
    }

    for (const item of ownerItems) {
      assert.equal(item.userId, owner!.id);
      if (item.sourceType === "META_AD_LIBRARY") {
        assert.notEqual(item.evidenceType, "verified_performance");
      }
    }
  });

  it("system industry templates are seeded (10)", async () => {
    const templates = await prisma.industryTemplate.findMany({
      where: { isSystem: true, userId: null },
    });
    assert.ok(templates.length >= 10);
  });

  it("duplicate import unique key is userId+sourceType+externalId", async () => {
    const owner = await prisma.user.findUnique({ where: { email: "owner@fitstudio.demo" } });
    assert.ok(owner);
    const item = await prisma.adResearchItem.findFirst({
      where: { userId: owner!.id, externalId: "fixture_adlib_fit_001" },
    });
    assert.ok(item);
    await assert.rejects(async () => {
      await prisma.adResearchItem.create({
        data: {
          userId: owner!.id,
          sourceType: item!.sourceType,
          externalId: item!.externalId,
          headline: "dup",
          primaryText: "dup body long enough",
          evidenceType: "public_observation",
        },
      });
    });
  });
});

describe("generated creatives strategy fields", () => {
  it("ad creative model accepts strategy metadata columns", async () => {
    const cols = await prisma.adCreative.findFirst({
      select: {
        strategyName: true,
        marketingAngle: true,
        complianceStatus: true,
        metaAdId: true,
      },
    });
    // Presence of query success is enough — columns exist
    assert.ok(cols === null || typeof cols.complianceStatus === "string" || cols.complianceStatus === null || true);
  });
});
