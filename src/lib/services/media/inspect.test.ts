import assert from "node:assert/strict";
import { test, before, after } from "node:test";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import sharp from "sharp";
import { PrismaClient } from "@prisma/client";
import { inspectMedia, detectMedia, videoMetadata, MAX_MEDIA_BYTES } from "./inspect";
import { ingestMedia } from "./library";
import { identityFields } from "../onboarding/business-policy";
import { ensureFfmpegPaths } from "./ffmpeg-runtime";
import { trimVideo } from "./video";
import { readObjectBuffer } from "./storage";

const dir = mkdtempSync(path.join(tmpdir(), "campaignly-media-test-"));
const database = path.join(dir, "test.db");
writeFileSync(database, "");
const url = "file:" + database.replaceAll("\\", "/");
const db = new PrismaClient({ datasources: { db: { url } } });
let video: Buffer;
before(async () => {
  process.env.MEDIA_LOCAL_DIR = path.join(dir, "media");
  process.env.USE_MOCK_S3 = "true";
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "db", "push", "--schema", "prisma/schema.prisma", "--skip-generate"], { env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
  const bins = await ensureFfmpegPaths();
  assert.ok(bins.ffmpegPath && bins.ffprobePath, "Media integration tests require FFmpeg and FFprobe");
  const file = path.join(dir, "fixture.mp4");
  execFileSync(bins.ffmpegPath, ["-v", "error", "-f", "lavfi", "-i", "color=c=blue:s=320x180:r=25", "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=44100", "-t", "2.4", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-y", file], { windowsHide: true, timeout: 20000 });
  video = await readFile(file);
});
after(async () => { await db.$disconnect(); rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); });

test("image inspection decodes bytes, corrects orientation and creates a thumbnail", async () => {
  const image = await sharp({ create: { width: 160, height: 80, channels: 3, background: "red" } }).jpeg().withMetadata({ orientation: 6 }).toBuffer();
  const result = await inspectMedia(image);
  assert.equal(result.mimeType, "image/jpeg");
  assert.equal(result.width, 80); assert.equal(result.height, 160);
  assert.ok(result.thumbnail?.length);
  assert.equal(result.contentHash.length, 64);
  assert.equal(result.sizeBytes, image.length);
});

test("unsupported, oversized, empty and corrupt media is rejected", async () => {
  assert.throws(() => detectMedia(Buffer.from("<html>not an image</html>")));
  for (const buffer of [Buffer.alloc(0), Buffer.alloc(MAX_MEDIA_BYTES + 1), Buffer.from([255, 216, 255, 0, 0])]) await assert.rejects(inspectMedia(buffer));
});

test("real video metadata and trim outputs use measured duration and dimensions", async () => {
  const result = await inspectMedia(video);
  assert.equal(result.width, 320); assert.equal(result.height, 180);
  assert.ok(result.durationMs! >= 2400 && result.durationMs! < 2600);
  assert.equal(result.hasAudio, true);
  assert.ok(result.thumbnail?.length);
  const trimmed = await trimVideo({ buffer: video, userId: "test", filename: "fixture.mp4", startSec: 0.4, endSec: 1.4 });
  assert.equal(trimmed.width, 320); assert.equal(trimmed.height, 180);
  const measured = await inspectMedia(await readObjectBuffer(trimmed.storageKey, trimmed.url), false);
  assert.ok(measured.durationMs! >= 950 && measured.durationMs! < 1200);
});

test("rotation, missing audio and invalid durations are handled explicitly", () => {
  const metadata = videoMetadata({ streams: [{ codec_type: "video", width: 1920, height: 1080, side_data_list: [{ rotation: -90 }] }], format: { duration: "3.125" } });
  assert.equal(metadata.width, 1080); assert.equal(metadata.height, 1920);
  assert.equal(metadata.hasAudio, false); assert.equal(metadata.durationMs, 3125);
  assert.throws(() => videoMetadata({ streams: [], format: { duration: "NaN" } }));
});

test("imports retain provenance, deduplicate within an owner and isolate other owners", async () => {
  const owner = await db.user.create({ data: { email: "owner@example.test", name: "Owner", passwordHash: "test", business: { create: { businessName: "Studio", industry: "Fitness", website: "https://example.com", onboardingComplete: true, ...identityFields("example.com", "Studio") } } }, include: { business: true } });
  const ticket = { userId: owner.id, businessId: owner.business!.id, host: "example.com", pageUrl: "https://example.com/gallery", url: "https://cdn.example.net/photo.png", mediaType: "image" as const };
  const buffer = await sharp({ create: { width: 200, height: 100, channels: 3, background: "green" } }).png().toBuffer();
  const input = { userId: owner.id, buffer, filename: "wrong.jpg", mimeType: "image/jpeg", ticket };
  const results = await Promise.all([ingestMedia(db, input), ingestMedia(db, input)]);
  assert.equal(results.filter(r => r.duplicate).length, 1);
  assert.equal(results[0].asset.id, results[1].asset.id);
  const asset = results[0].asset;
  assert.equal(asset.mimeType, "image/png"); assert.equal(asset.filename, "wrong.png");
  assert.equal(asset.businessId, owner.business!.id);
  assert.equal(asset.sourceUrl, ticket.url); assert.equal(asset.sourcePageUrl, ticket.pageUrl);
  assert.ok(asset.importedAt && asset.rightsConfirmedAt && asset.thumbnailStorageKey);
  const files = await readdir(path.join(dir, "media"));
  assert.equal(files.filter(file => file.includes(owner.id)).length, 2, "duplicate temporary storage is removed");
  const other = await db.user.create({ data: { email: "other@example.test", name: "Other", passwordHash: "test" } });
  await assert.rejects(ingestMedia(db, { ...input, userId: other.id }));
  const separate = await ingestMedia(db, { ...input, userId: other.id, ticket: undefined });
  assert.notEqual(separate.asset.id, asset.id);
  await assert.rejects(ingestMedia(db, { ...input, ticket: { ...ticket, host: "other.com" } }));
  const pixel = await sharp({ create: { width: 1, height: 1, channels: 3, background: "white" } }).png().toBuffer();
  await assert.rejects(ingestMedia(db, { ...input, buffer: pixel }));
  assert.equal(await db.mediaAsset.count({ where: { userId: owner.id } }), 1);
});
