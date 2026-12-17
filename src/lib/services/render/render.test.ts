import assert from "node:assert/strict";
import { test, before, after } from "node:test";
import { mkdtempSync, writeFileSync, rmSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import sharp from "sharp";
import { PrismaClient } from "@prisma/client";
import { identityFields } from "../onboarding/business-policy";
import { createStoryboardProject, saveStoryboardProject } from "../storyboard/projects";
import { inspectMedia } from "../media/inspect";
import { putObject } from "../media/storage";
import { ensureFfmpegPaths } from "../media/ffmpeg-runtime";
import { enqueueRender, controlRender, claimRender, heartbeat } from "./jobs";
import { runNextRender, cleanupRenderArtifacts } from "./worker";
import { parseCaptionTrack, clipCues } from "./captions";
import { renderOptionsSchema } from "./types";

const dir = mkdtempSync(path.join(tmpdir(), "campaignly-render-tests-"));
const file = path.join(dir, "test.db"); writeFileSync(file, "");
const url = "file:" + file.replaceAll("\\", "/");
const db = new PrismaClient({ datasources: { db: { url } } });
const options = renderOptionsSchema.parse({ resolution: 720 });
let serial = 0;
before(() => {
  process.env.USE_MOCK_S3 = "true"; process.env.MEDIA_LOCAL_DIR = path.join(dir, "media");
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "db", "push", "--schema", "prisma/schema.prisma", "--skip-generate"], { env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
});
after(async () => { await db.$disconnect(); rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); });
async function fixture(aspectRatio: "9:16" | "1:1" | "16:9" = "9:16", durationSec: 15 | 30 = 15, video = false) {
  const user = await db.user.create({ data: { email: `render-${++serial}@example.test`, name: "Owner", passwordHash: "test", business: { create: { businessName: "Studio & Co", industry: "Fitness", services: "Classes", website: "example.com", onboardingComplete: true, ...identityFields("example.com", "Studio & Co") } } }, include: { business: true } });
  const bytes = await sharp({ create: { width: 640, height: 360, channels: 3, background: "#179b98" } }).png().toBuffer();
  const metadata = await inspectMedia(bytes, false);
  const { thumbnail: _thumbnail, ext: _ext, ...fields } = metadata; void _thumbnail; void _ext;
  const stored = await putObject({ key: `uploads/${user.id}/image.png`, body: bytes, contentType: "image/png" });
  const asset = await db.mediaAsset.create({ data: { ...fields, ...{ url: stored.url, storageKey: stored.storageKey }, userId: user.id, businessId: user.business!.id, filename: "image.png" } });
  const assetIds = [asset.id];
  if (video) {
    const bins = await ensureFfmpegPaths(); const filename = path.join(dir, `source-${serial}.mp4`);
    execFileSync(bins.ffmpegPath!, ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=size=640x360:rate=30", "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000", "-t", "8", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", filename], { windowsHide: true });
    const bytes = (await import("node:fs/promises")).readFile(filename); const buffer = await bytes;
    const { thumbnail, ext, ...videoFields } = await inspectMedia(buffer, false); void thumbnail; void ext;
    const stored = await putObject({ key: `uploads/${user.id}/clip.mp4`, body: buffer, contentType: "video/mp4" });
    const track = await putObject({ key: `uploads/${user.id}/captions.vtt`, body: Buffer.from("WEBVTT\n\n00:00:00.000 --> 00:00:03.000\nHello & welcome\n\n00:00:03.000 --> 00:00:07.500\nClasses available\n"), contentType: "text/vtt" });
    const clip = await db.mediaAsset.create({ data: { ...videoFields, url: stored.url, storageKey: stored.storageKey, userId: user.id, businessId: user.business!.id, filename: "clip.mp4", captionTrackUrl: track.url, captions: "Hello & welcome. Classes available." } });
    assetIds.push(clip.id);
  }
  const project = await createStoryboardProject(db, user.id, { name: "Render fixture", brief: { assetIds, objective: "LEADS", durationSec, aspectRatio, cta: "Learn More", offer: "", offerConfirmed: false, audio: video ? "original" : "mute", logoAssetId: asset.id } });
  return { user, asset, project };
}
test("captions require confirmation, valid timing and clipping", () => {
  assert.throws(() => renderOptionsSchema.parse({ includeCaptions: true }));
  const cues = parseCaptionTrack("WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nhello\n", 4000);
  assert.deepEqual(clipCues(cues, 2000, 1000), [{ startMs: 0, endMs: 1000, text: "hello" }]);
  assert.throws(() => parseCaptionTrack("WEBVTT\n\n00:00:01.000 --> 00:00:05.000\nhello", 4000));
  assert.throws(() => parseCaptionTrack("WEBVTT\n\n00:00:01.000 --> 00:00:03.000\n<script>", 4000));
});
test("queue is owner-scoped, idempotent, and protects active revisions", async () => {
  const { user, project } = await fixture(); const other = await fixture();
  await assert.rejects(enqueueRender(db, other.user.id, project.id, 1, options), /not found/);
  const jobs = await Promise.all([enqueueRender(db, user.id, project.id, 1, options), enqueueRender(db, user.id, project.id, 1, options)]);
  assert.equal(jobs[0].id, jobs[1].id);
  await assert.rejects(controlRender(db, other.user.id, jobs[0].id, "cancel"), /not found/);
  await assert.rejects(saveStoryboardProject(db, user.id, project.id, 1, JSON.parse(project.storyboardJson)), /active renders/);
  await controlRender(db, user.id, jobs[0].id, "cancel");
  assert.equal((await db.renderJob.findUniqueOrThrow({ where: { id: jobs[0].id } })).status, "cancelled");
  await controlRender(db, user.id, jobs[0].id, "retry");
  await controlRender(db, user.id, jobs[0].id, "cancel");
  await db.businessProfile.update({ where: { userId: user.id }, data: { services: "Changed" } });
  await assert.rejects(controlRender(db, user.id, jobs[0].id, "retry"), /Source details changed/);
});
test("leases fence duplicate workers and recover crashes with bounded attempts", async () => {
  const { user, project } = await fixture(); const queued = await enqueueRender(db, user.id, project.id, 1, options);
  const claims = await Promise.all([claimRender(db, "first"), claimRender(db, "second")]);
  assert.equal(claims.filter(Boolean).length, 1); const first = claims.find(Boolean)!;
  assert.equal(await heartbeat(db, first.job), true);
  await db.renderJob.update({ where: { id: queued.id }, data: { leaseExpiresAt: new Date(0) } });
  const second = await claimRender(db, "replacement"); assert.ok(second);
  assert.notEqual(first.job.leaseToken, second.job.leaseToken);
  assert.equal(await heartbeat(db, first.job), false);
  await db.renderJob.update({ where: { id: queued.id }, data: { leaseExpiresAt: new Date(0), attempts: 3 } });
  assert.equal(await claimRender(db, "exhausted"), null);
  assert.equal((await db.renderJob.findUniqueOrThrow({ where: { id: queued.id } })).status, "failed");
});
for (const [aspectRatio, durationSec, video] of [["9:16", 15, false], ["1:1", 15, true], ["16:9", 30, false]] as const) test(`real worker renders ${aspectRatio} ${durationSec}s with ${video ? "audio and captions" : "images and logo"}`, { timeout: 300000 }, async () => {
  const { user, project } = await fixture(aspectRatio, durationSec, video);
  const plan = JSON.parse(project.storyboardJson); plan.scenes[0].motion = "slow_zoom";
  plan.scenes[1].transition = "fade"; plan.scenes[1].transitionMs = 300;
  plan.scenes[1].framing = { fit: "cover", anchor: "right" };
  await saveStoryboardProject(db, user.id, project.id, 1, plan);
  const opts = { ...options, resolution: video ? 1080 as const : 720 as const, includeCaptions: video, captionsConfirmed: video };
  const job = await enqueueRender(db, user.id, project.id, 2, opts);
  assert.equal(await runNextRender(db, "integration"), true);
  const completed = await db.renderJob.findUniqueOrThrow({ where: { id: job.id }, include: { outputAsset: true } });
  assert.equal(completed.status, "succeeded", completed.lastError || undefined);
  assert.ok(completed.outputAsset?.thumbnailUrl); assert.equal(completed.progress, 100);
  assert.ok(Math.abs(completed.outputAsset!.durationMs! - durationSec * 1000) <= 150);
  assert.equal(completed.outputAsset!.hasAudio, true);
  if (video) {
    assert.equal(completed.outputAsset!.width, 1080);
    const bins = await ensureFfmpegPaths();
    const output = path.join(process.env.MEDIA_LOCAL_DIR!, completed.outputAsset!.storageKey!.slice(6));
    const probe = spawnSync(bins.ffmpegPath!, ["-hide_banner", "-i", output, "-vn", "-af", "volumedetect", "-f", "null", "-"], { encoding: "utf8", windowsHide: true });
    assert.equal(probe.status, 0); const volume = /mean_volume: ([-\d.]+) dB/.exec(probe.stderr);
    assert.ok(volume && Number(volume[1]) > -50, "Original audio must remain audible in the export");
  }
  assert.equal((await enqueueRender(db, user.id, project.id, 2, opts)).outputAssetId, completed.outputAssetId);
  await cleanupRenderArtifacts(db, new Date(Date.now() + 1000));
  assert.ok(readdirSync(process.env.MEDIA_LOCAL_DIR!).some(name => completed.outputAsset!.storageKey === "local:" + name));
});
test("cancelled running jobs cannot heartbeat or publish and are reaped", async () => {
  const { user, project } = await fixture(); const job = await enqueueRender(db, user.id, project.id, 1, options);
  const claim = await claimRender(db, "cancel-test"); assert.ok(claim);
  await controlRender(db, user.id, job.id, "cancel");
  assert.equal(await heartbeat(db, claim.job), false);
  await db.renderJob.update({ where: { id: job.id }, data: { leaseExpiresAt: new Date(0) } });
  assert.equal(await claimRender(db, "reaper"), null);
  assert.equal((await db.renderJob.findUniqueOrThrow({ where: { id: job.id } })).status, "cancelled");
});
test("changed source bytes fail safely without publishing an output", async () => {
  const { user, project, asset } = await fixture();
  const job = await enqueueRender(db, user.id, project.id, 1, options);
  const replacement = await sharp({ create: { width: 640, height: 360, channels: 3, background: "red" } }).png().toBuffer();
  writeFileSync(path.join(process.env.MEDIA_LOCAL_DIR!, asset.storageKey!.slice(6)), replacement);
  await runNextRender(db, "changed-source");
  const failed = await db.renderJob.findUniqueOrThrow({ where: { id: job.id } });
  assert.equal(failed.status, "failed"); assert.equal(failed.outputAssetId, null);
  await cleanupRenderArtifacts(db, new Date(Date.now() + 1000));
  assert.equal((await db.renderJob.findUniqueOrThrow({ where: { id: job.id } })).stagingJson, "[]");
});
