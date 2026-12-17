import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFileSync, execFile } from "node:child_process";
import { promisify } from "node:util";
import { createServer } from "node:http";
import { PrismaClient } from "@prisma/client";
import next from "next";
import sharp from "sharp";
import { SignJWT } from "jose";

const dir = mkdtempSync(path.join(tmpdir(), "campaignly-api-"));
writeFileSync(path.join(dir, "test.db"), "");
process.env.DATABASE_URL = "file:" + path.join(dir, "test.db").replaceAll("\\", "/");
process.env.JWT_SECRET = "isolated-identity-api-test-secret";
process.env.NODE_ENV = "development";
process.env.MEDIA_LOCAL_DIR = path.join(dir, "media");
process.env.USE_MOCK_S3 = "true";
process.env.USE_MOCK_AI = "true";
delete process.env.VERCEL;
execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "db", "push", "--schema", "prisma/schema.prisma", "--skip-generate"], { env: process.env, stdio: "pipe" });
const db = new PrismaClient({ datasources: { db: { url: process.env.DATABASE_URL } } });
const app = next({ dev: true, hostname: "127.0.0.1", conf: { distDir: ".next-identity-tests" } });
let server;
try {
  await app.prepare();
  const handle=app.getRequestHandler();
  server = createServer((req,res)=>{
    // The isolated upload directory is outside Next's public folder.
    if(process.argv.includes("--brand-live") && /^\/uploads\/[\w.-]+\.png$/.test(req.url||"")){
      try {
        const bytes=readFileSync(path.join(dir,"media",path.basename(req.url)));
        res.writeHead(200,{"Content-Type":"image/png"}).end(bytes);
      } catch {res.writeHead(404).end();}
      return;
    }
    return handle(req,res);
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  let cookie = "";
  async function request(route, method, body, expected = 200) {
    const res = await fetch(base + route, { method, headers: { "Content-Type": "application/json", Cookie: cookie }, body: body === undefined ? undefined : JSON.stringify(body) });
    const data = await res.json();
    assert.equal(res.status, expected, JSON.stringify(data));
    const session = res.headers.getSetCookie().find(value => value.startsWith("campaignly_session="));
    if (session) cookie = session.split(";")[0];
    return data;
  }
  await request("/api/onboarding", "PUT", { businessName: "Unauthorized" }, 401);
  await request("/api/storyboards", "GET", undefined, 401);
  const registered = await request("/api/auth", "POST", { action: "register", name: "Test Owner", email: "identity-api@example.test", password: "Test-only-password123!" });
  if (process.argv.includes("--brand-live")) {
    const { chromium } = await import("playwright-core");
    const browser = await chromium.launch({channel:process.env.BRAND_CHROMIUM_PATH?undefined:"chrome",executablePath:process.env.BRAND_CHROMIUM_PATH||undefined});
    try {
      const website = "https://www.o2performance.com.au";
      await request("/api/onboarding","PUT",{businessName:"O2 Performance",industry:"Fitness",category:"Gym",targetAudience:"Local adults",location:"Sydney",services:"Fitness classes",website,complete:true});
      await request("/api/onboarding/brand","POST",{url:"https://other.example.com"},409);
      const context=await browser.newContext();
      await context.addCookies([{name:"campaignly_session",value:cookie.slice(cookie.indexOf("=")+1),url:base}]);
      const page=await context.newPage();
      page.setDefaultTimeout(90000);
      await page.goto(base+"/dashboard/settings");
      const response=page.waitForResponse(r=>r.url().endsWith("/api/onboarding/brand"));
      await page.getByRole("button",{name:"Extract Brand Identity"}).click();
      const scan=await (await response).json();
      assert.ok(scan.identity,scan.error);
      console.log(scan.identity.pages,scan.identity.fonts.heading,scan.candidates.map(c=>c.source));
      assert.ok(scan.candidates[0].source.includes("Header"));
      assert.ok(scan.identity.colors.primary);
      await page.getByRole("button",{name:"Apply to profile"}).click();
      await page.getByText("Apply to profile",{exact:true}).waitFor({state:"hidden",timeout:20000});
      await page.getByText("Advanced brand details",{exact:true}).click();
      await page.getByLabel("buttonRadius",{exact:true}).fill("17px");
      const saved=page.waitForResponse(r=>r.url().endsWith("/api/onboarding")&&r.request().method()==="PUT");
      await page.getByRole("button",{name:"Save Brand Identity & Profile"}).click();
      const result=await (await saved).json();
      assert.ok(result.business,result.error);
      await page.reload();
      await page.getByAltText("Logo preview",{exact:true}).evaluate(img=>img.decode());
      await page.getByText("Advanced brand details",{exact:true}).click();
      assert.equal(await page.getByLabel("buttonRadius",{exact:true}).inputValue(),"17px");
      const {business}=await request("/api/onboarding","GET");
      assert.ok(business.logoUrl.startsWith("/uploads/"));
      assert.equal(JSON.parse(business.brandColors).identity.design.buttonRadius,"17px");
      console.log("PASS: rendered site, selected logo, saved manual edit, reloaded Settings and retrieved brand identity.");
    } finally { await browser.close(); }
  } else {
  const profile = { businessName: "Original Studio", industry: "Fitness", category: "Gym", targetAudience: "Local adults", location: "Sydney", services: "Fitness classes", website: "https://example.com", complete: true };
  await request("/api/onboarding", "PUT", profile);
  const workspace = await request("/api/onboarding/workspace", "GET");
  assert.equal(workspace.confirmed, true);
  for (const change of [{ businessName: "Other Studio" }, { website: "https://other.com" }, { website: "" }, { complete: false }])
    await request("/api/onboarding", "PUT", change, 409);
  const draft = { step: 0, method: "website", description: "", form: {
    businessName: "Other Studio", industry: "Fitness", industryOther: "", category: "Gym", services: "Classes", targetAudience: "Adults", location: "Sydney", website: "https://other.com",
    brandTone: "professional", communicationStyle: "friendly", brandFont: "system", logoUrl: "", primary: "#123456", secondary: "#abcdef",
  }, sources: {}, warnings: [] };
  for (const action of ["analyse", "save", "confirm"])
    await request("/api/onboarding/workspace", "POST", { action, draft, approved: true }, 409);
  await request("/api/onboarding/logo", "POST", { url: "https://other.com/logo.png" }, 409);
  const edited = await request("/api/onboarding", "PUT", { services: "Personal training", location: "Melbourne" });
  assert.equal(edited.business.businessName, profile.businessName);
  assert.equal(edited.business.services, "Personal training");
  assert.ok(edited.business.identityLockedAt);
  const saved = await db.businessProfile.findUniqueOrThrow({ where: { userId: registered.user.id } });
  assert.equal(saved.approvedWebsiteHost, "example.com");
  assert.equal(saved.onboardingComplete, true);
  // Reproduce the historical completed-profile/missing-workspace mismatch.
  await db.onboardingWorkspace.delete({ where: { userId: registered.user.id } });
  await db.businessProfile.update({ where: { userId: registered.user.id }, data: { identityLockedAt: null, approvedWebsiteHost: null } });
  await request("/api/onboarding/workspace", "POST", { action: "analyse", draft }, 409);
  assert.ok((await db.onboardingWorkspace.findUniqueOrThrow({ where: { userId: registered.user.id } })).confirmedAt);
  const mediaPage = await fetch(base + "/dashboard/media", { headers: { Cookie: cookie } });
  assert.equal(mediaPage.status, 200);
  assert.match(await mediaPage.text(), /Import from business website/);
  // Phase 2: real file upload, deduplication and the import authorization boundary.
  const image = await sharp({ create: { width: 240, height: 120, channels: 3, background: "blue" } }).png().toBuffer();
  const upload = async () => {
    const form = new FormData();
    form.append("file", new Blob([image], { type: "image/jpeg" }), "mislabelled.jpg");
    const response = await fetch(base + "/api/media", { method: "POST", headers: { Cookie: cookie }, body: form });
    const result = await response.json();
    assert.equal(response.status, 200, JSON.stringify(result));
    return result;
  };
  const first = await upload(), duplicate = await upload();
  assert.equal(first.asset.mimeType, "image/png");
  assert.equal(first.asset.width, 240); assert.equal(first.asset.height, 120);
  assert.ok(first.asset.inspectedAt && first.asset.thumbnailUrl && first.asset.contentHash);
  assert.equal(duplicate.duplicate, true); assert.equal(duplicate.asset.id, first.asset.id);
  const library = await request("/api/media", "GET");
  assert.equal(library.assets.length, 1);
  await request("/api/media/import", "GET");
  await request("/api/media/import", "POST", { action: "import", token: "invalid", rightsConfirmed: false }, 400);
  await request("/api/media/import", "POST", { action: "import", token: "invalid", rightsConfirmed: true }, 400);
  const ticket = await new SignJWT({ userId: registered.user.id, businessId: "wrong-business", host: "example.com", pageUrl: "https://example.com", url: "https://cdn.example.com/photo.png", mediaType: "image" }).setProtectedHeader({ alg: "HS256" }).setAudience("website-media-import").setExpirationTime("15m").sign(new TextEncoder().encode(process.env.JWT_SECRET));
  await request("/api/media/import", "POST", { action: "import", token: ticket, rightsConfirmed: true }, 409);
  await request("/api/media/import/preview?token=" + ticket, "GET", undefined, 409);
  const storyboardPage = await fetch(base + "/dashboard/media/storyboards", { headers: { Cookie: cookie } });
  assert.equal(storyboardPage.status, 200);
  assert.match(await storyboardPage.text(), /Video storyboards/);
  const storyboardBrief = { assetIds: [first.asset.id], objective: "LEADS", durationSec: 15, aspectRatio: "9:16", cta: "Learn More", offer: "", offerConfirmed: false, audio: "mute", logoAssetId: null };
  const generated = await request("/api/storyboards", "POST", { name: "API storyboard", brief: storyboardBrief, useTemplate: true }, 201);
  assert.equal(generated.project.source, "template");
  assert.equal(generated.project.plan.durationMs, 15000);
  assert.equal((await request("/api/storyboards", "GET")).projects.length, 1);
  await request("/api/media", "POST", { action: "delete", assetId: first.asset.id }, 400);
  const invented = structuredClone(generated.project.plan);
  invented.scenes[0].overlays[0].text = "Guaranteed 100% results";
  await request("/api/storyboards", "PATCH", { id: generated.project.id, revision: 1, plan: invented }, 422);
  const renderRequest = { projectId: generated.project.id, revision: 1, options: { resolution: 720 } };
  const queuedRender = await request("/api/render-jobs", "POST", renderRequest, 202);
  assert.equal((await request("/api/render-jobs", "POST", renderRequest, 202)).job.id, queuedRender.job.id);
  assert.equal((await request("/api/render-jobs?projectId=" + generated.project.id, "GET")).jobs.length, 1);
  assert.equal(queuedRender.job.leaseToken, undefined);
  await request("/api/storyboards", "DELETE", { id: generated.project.id }, 409);
  await request("/api/storyboards", "PATCH", { id: generated.project.id, revision: 1, plan: generated.project.plan }, 409);
  const ownerCookie = cookie;
  await request("/api/auth", "POST", { action: "register", name: "Other Owner", email: "other-storyboard@example.test", password: "Test-only-password123!" });
  await request("/api/onboarding", "PUT", { ...profile, businessName: "Other Studio", website: "https://other.example.com" });
  await request("/api/storyboards?id=" + generated.project.id, "GET", undefined, 404);
  await request("/api/storyboards", "PATCH", { id: generated.project.id, revision: 1, plan: generated.project.plan }, 404);
  await request("/api/storyboards", "POST", { name: "Foreign files", brief: storyboardBrief, useTemplate: true }, 422);
  await request("/api/render-jobs", "PATCH", { id: queuedRender.job.id, action: "cancel" }, 404);
  await request("/api/render-jobs", "POST", renderRequest, 404);
  assert.equal((await request("/api/render-jobs", "GET")).jobs.length, 0);
  const otherCookie = cookie;
  cookie = ownerCookie;
  await request("/api/render-jobs", "PATCH", { id: queuedRender.job.id, action: "cancel" });
  await request("/api/render-jobs", "PATCH", { id: queuedRender.job.id, action: "retry" });
  await request("/api/render-jobs", "PATCH", { id: queuedRender.job.id, action: "cancel" });
  console.log("PASS: render API enqueues idempotently, isolates owners, protects active revisions and supports cancellation/retry.");
  // Phase 5: real worker output becomes an owned, format-matched campaign draft.
  await request("/api/render-jobs", "PATCH", { id: queuedRender.job.id, action: "retry" });
  await promisify(execFile)(process.execPath, ["--import", "tsx", "scripts/media-worker.ts", "--once"], { env: process.env, timeout: 120000, windowsHide: true });
  const completedRender = (await request("/api/render-jobs", "GET")).jobs[0];
  assert.equal(completedRender.status, "succeeded", completedRender.lastError);
  const videoId = completedRender.outputAsset.id;
  const renderedMedia = (await request("/api/media", "GET")).assets.find(a => a.id === videoId);
  assert.equal(renderedMedia.renderedBy.projectRevision, 1);
  assert.equal(renderedMedia.renderedBy.projectId, generated.project.id);
  assert.equal(renderedMedia.renderedBy.leaseToken, undefined);
  const copy = await db.adCreative.create({ data: { userId: registered.user.id, headline: "Explore our classes", primaryText: "Discover classes at Original Studio.", cta: "Learn More", complianceScore: 90 } });
  const campaignInput = { name: "Rendered video campaign", adCreativeId: copy.id, mediaAssetId: videoId, deploy: false, placements: ["story_reels"] };
  await request("/api/campaigns", "POST", { ...campaignInput, placements: ["feed_square"] }, 409);
  const campaignDraft = (await request("/api/campaigns", "POST", campaignInput)).campaign;
  assert.equal(campaignDraft.mediaAssetId, videoId);
  assert.equal(campaignDraft.status, "DRAFT"); assert.equal(campaignDraft.metaCampaignId, null);
  assert.equal(JSON.parse(campaignDraft.placements)[0], "story_reels");
  await request("/api/media", "POST", { action: "delete", assetId: videoId }, 400);
  await db.mediaAsset.update({ where: { id: videoId }, data: { processingStatus: "failed" } });
  await request("/api/campaigns", "POST", campaignInput, 409);
  const review = await request("/api/campaigns", "PATCH", { id: campaignDraft.id, action: "review" });
  assert.equal(review.campaign.localStatus, "DRAFT"); assert.ok(review.mediaIssue);
  await db.mediaAsset.update({ where: { id: videoId }, data: { processingStatus: "ready" } });
  cookie = otherCookie;
  const foreignUser = await db.user.findUniqueOrThrow({ where: { email: "other-storyboard@example.test" } });
  const foreignCopy = await db.adCreative.create({ data: { userId: foreignUser.id, headline: "Other classes", primaryText: "Explore our classes" } });
  await request("/api/campaigns", "POST", { ...campaignInput, adCreativeId: foreignCopy.id }, 404);
  await request("/api/campaigns?id=" + campaignDraft.id, "GET", undefined, 404);
  cookie = ownerCookie;
  const campaignPage = await fetch(base + "/dashboard/campaigns?mediaAssetId=" + videoId, { headers: { Cookie: cookie } });
  assert.equal(campaignPage.status, 200); assert.match(await campaignPage.text(), /Campaigns/);
  console.log("PASS: uploaded media renders through a real worker into a campaign draft; placement, readiness, ownership and deletion protections hold.");

  await request("/api/storyboards", "PATCH", { id: generated.project.id, revision: 1, plan: generated.project.plan });
  await request("/api/storyboards", "PATCH", { id: generated.project.id, revision: 1, plan: generated.project.plan }, 409);
  await request("/api/media", "POST", { action: "inspect", assetId: first.asset.id });
  assert.ok((await request("/api/storyboards?id=" + generated.project.id, "GET")).project.staleReason);
  await request("/api/storyboards", "PATCH", { id: generated.project.id, revision: 2, plan: generated.project.plan }, 409);
  await request("/api/storyboards", "DELETE", { id: generated.project.id });
  console.log("PASS: storyboard UI/API creates validated drafts, rejects invented copy and foreign assets, and detects revision/source conflicts.");
  await request("/api/media", "POST", { action: "delete", assetId: first.asset.id });
  assert.equal((await request("/api/media", "GET")).assets.length, 1);
  assert.equal((await request("/api/campaigns?id=" + campaignDraft.id, "GET")).campaign.mediaAssetId, videoId);
  console.log("PASS: media upload inspects real bytes, stores thumbnails, deduplicates and enforces import rights/business checks.");
  console.log("PASS: authenticated API rejects replacement, reset, re-analysis and unrelated logo imports; ordinary edits and legacy repair succeed.");
  }
} catch(error) {
  console.error(error instanceof Error ? error.message.slice(0,600) : "API test failed");
  process.exitCode=1;
} finally {
  server?.closeAllConnections();
  if (server) await new Promise(resolve => server.close(resolve));
  await app.close();
  await db.$disconnect();
  await globalThis.prisma?.$disconnect();
  // Release the Next route client before removing SQLite on Windows.
  try { rmSync(dir, { recursive: true, force: true }); } catch { console.log("Temporary API test database retained until process exit: " + dir); }
}

// Next development workers can retain handles after app.close().
process.exit(process.exitCode || 0);
