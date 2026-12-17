import assert from "node:assert/strict";
import { test } from "node:test";
import { campaignMediaIssue, type CampaignMedia } from "./campaign-media";
const media: CampaignMedia = { source: "storyboard_render", userId: "owner", businessId: "business", mediaType: "video", processingStatus: "ready", storageKey: "local:output.mp4", inspectedAt: new Date(), width: 720, height: 1280, durationMs: 15000, placement: "story_reels", renderedBy: { userId: "owner", status: "succeeded" } };
const check = (change: Partial<CampaignMedia> = {}, placements = ["story_reels"]) => campaignMediaIssue({ ...media, ...change }, "owner", "business", placements);
test("completed rendered formats map to matching campaign placements", () => {
  assert.equal(check(), null);
  assert.equal(check({ width: 1080, height: 1080, placement: "feed_square" }, ["feed_square"]), null);
  assert.equal(check({ width: 1920, height: 1080, placement: "landscape" }, ["landscape"]), null);
  assert.match(check({}, ["feed_square"])!, /matching/);
  assert.match(check({}, ["story_reels", "landscape"])!, /matching/);
  assert.match(check({ width: 1000 })!, /dimensions/);
});
test("foreign, unfinished and incomplete exports cannot become campaign media", () => {
  for (const change of [{ userId: "other" }, { businessId: "other" }, { processingStatus: "processing" }, { renderedBy: null }, { renderedBy: { userId: "other", status: "succeeded" } }, { renderedBy: { userId: "owner", status: "failed" } }, { inspectedAt: null }, { storageKey: null }, { mediaType: "image" }]) assert.ok(check(change));
});
test("existing ready uploads keep their existing campaign behavior", () => {
  assert.equal(check({ source: "upload", renderedBy: null, inspectedAt: null }, ["feed_square"]), null);
  assert.ok(check({ source: "upload", processingStatus: "failed" }));
});
