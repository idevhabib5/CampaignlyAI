/**
 * Brand color extraction unit tests.
 * Run: npx tsx --test src/lib/services/onboarding/brand-colors.test.ts
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { extractBrandColors, normalizeHexColor } from "./brand-colors";

describe("normalizeHexColor", () => {
  it("normalizes 6-digit hex", () => {
    assert.equal(normalizeHexColor("#0f766e", "#000000"), "#0F766E");
  });
  it("expands 3-digit hex", () => {
    assert.equal(normalizeHexColor("#abc", "#000000"), "#AABBCC");
  });
  it("falls back on invalid", () => {
    assert.equal(normalizeHexColor("nope", "#112233"), "#112233");
  });
});

describe("extractBrandColors", () => {
  it("extracts colors from a solid teal PNG", async () => {
    const sharp = (await import("sharp")).default;
    // 16x16 solid teal #0F766E
    const buffer = await sharp({
      create: {
        width: 16,
        height: 16,
        channels: 3,
        background: { r: 15, g: 118, b: 110 },
      },
    })
      .png()
      .toBuffer();

    const colors = await extractBrandColors(buffer);
    assert.match(colors.primary, /^#[0-9A-F]{6}$/);
    assert.match(colors.secondary, /^#[0-9A-F]{6}$/);
    // Primary should be close to teal (allow quantization)
    const r = parseInt(colors.primary.slice(1, 3), 16);
    const g = parseInt(colors.primary.slice(3, 5), 16);
    const b = parseInt(colors.primary.slice(5, 7), 16);
    assert.ok(Math.abs(r - 15) < 40, `r=${r}`);
    assert.ok(Math.abs(g - 118) < 40, `g=${g}`);
    assert.ok(Math.abs(b - 110) < 40, `b=${b}`);
  });

  it("returns two distinct-ish colors for a two-tone image", async () => {
    const sharp = (await import("sharp")).default;
    const teal = await sharp({
      create: {
        width: 16,
        height: 16,
        channels: 3,
        background: { r: 15, g: 118, b: 110 },
      },
    })
      .png()
      .toBuffer();
    const orange = await sharp({
      create: {
        width: 16,
        height: 16,
        channels: 3,
        background: { r: 249, g: 115, b: 22 },
      },
    })
      .png()
      .toBuffer();
    const buffer = await sharp({
      create: { width: 32, height: 16, channels: 3, background: { r: 255, g: 255, b: 255 } },
    })
      .composite([
        { input: teal, left: 0, top: 0 },
        { input: orange, left: 16, top: 0 },
      ])
      .png()
      .toBuffer();

    const colors = await extractBrandColors(buffer);
    assert.notEqual(colors.primary, colors.secondary);
  });
});
