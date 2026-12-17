import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { recipe, suggest, parsePhoto } from "./photo";
import { renderPhoto } from "./photo-render";

const ad = suggest("photo1", "Personal training", "Studio", null);
test("suggestions use the requested topic without inventing a promotion", () => {
  assert.match(ad.primaryText, /Personal training/);
  assert.doesNotMatch(ad.primaryText, /free|trial|discount/i);
  assert.equal(recipe.safeParse({ ...ad, position: 101 }).success, false);
  assert.equal(recipe.safeParse({ ...ad, headline: " " }).success, false);
  assert.equal(parsePhoto("{}"), null);
  const snapshot = {
    ...ad,
    name: "Studio",
    businessId: "b",
    revision: 1,
    mediaId: "saved",
  };
  assert.deepEqual(parsePhoto(JSON.stringify(snapshot)), snapshot);
});
test("square export follows framing, preserves source and renders optional accent", async () => {
  const bytes = await sharp({
    create: { width: 600, height: 300, channels: 3, background: "red" },
  })
    .composite([
      {
        input: {
          create: { width: 300, height: 300, channels: 3, background: "blue" },
        },
        left: 300,
        top: 0,
      },
    ])
    .png()
    .toBuffer();
  const original = Buffer.from(bytes);
  const pixel = async (buf: Buffer, y: number) =>
    sharp(buf)
      .extract({ left: 540, top: y, width: 1, height: 1 })
      .raw()
      .toBuffer();
  const left = await renderPhoto(bytes, { ...ad, position: 0 });
  const right = await renderPhoto(bytes, {
    ...ad,
    position: 100,
    accent: "#00ff00",
  });
  const fit = await renderPhoto(bytes, { ...ad, fit: true });
  assert.equal((await sharp(right).metadata()).width, 1080);
  assert.equal((await sharp(right).metadata()).height, 1080);
  assert.ok((await pixel(left, 540))[0] > 245);
  assert.ok((await pixel(right, 540))[2] > 245);
  assert.ok((await pixel(right, 1070))[1] > 245);
  assert.ok((await pixel(fit, 10)).every((n) => n > 245));
  assert.deepEqual(bytes, original);
});
test("invalid image cannot produce a saved preview", async () => {
  await assert.rejects(renderPhoto(Buffer.from("missing"), ad));
});
