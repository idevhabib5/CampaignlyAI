import assert from "node:assert/strict";
import { test } from "node:test";
import { SignJWT } from "jose";
import { discoverMedia, mediaUrl, readLimitedBody, redirectMediaUrl, parseMediaPage, readCandidate, resolvePublicHost, signCandidate } from "./website-import";

process.env.JWT_SECRET = "isolated-media-ticket-test-secret";

test("discovers responsive images, direct videos and metadata, with explicit CDN provenance", () => {
  const parsed = parseMediaPage(`<img src="/photo.jpg" alt="Studio"><img src="/pixel.png" width="1"><img src="data:image/png,invalid">
    <picture><source srcset="https://cdn.example.net/photo.webp?w=480 480w, /large.webp 900w"></picture>
    <video><source src="/tour.mp4" type="video/mp4"></video><meta property="og:image" content="/social.png">
    <iframe src="https://youtube.com/embed/123"></iframe><a href="/gallery">Gallery</a><a href="https://other.com/gallery">Other</a>`, new URL("https://example.com"));
  assert.equal(parsed.candidates.length, 5);
  const cdn = parsed.candidates.find(c => c.externalHost)!;
  assert.equal(cdn.url, "https://cdn.example.net/photo.webp?w=480");
  assert.equal(cdn.pageUrl, "https://example.com/");
  assert.equal(parsed.candidates.find(c => c.mediaType === "video")?.url, "https://example.com/tour.mp4");
  assert.deepEqual(parsed.links, ["https://example.com/gallery"]);
});

test("URL and DNS validation reject private, mixed and credential-bearing destinations", async () => {
  for (const url of ["file:///tmp/video", "https://localhost/x", "https://127.0.0.1/x", "https://user:pass@example.com/x", "https://example.com:444/x", "https://[::1]/x"])
    assert.throws(() => mediaUrl(url));
  for (const addresses of [["127.0.0.1"], ["8.8.8.8", "10.0.0.1"], ["169.254.169.254"], []]) {
    const resolver = (async () => addresses.map(address => ({ address, family: 4 })));
    await assert.rejects(resolvePublicHost("example.com", resolver));
  }
  assert.equal(await resolvePublicHost("example.com", (async () => [{ address: "8.8.8.8", family: 4 }])), "8.8.8.8");
});

test("discovery bounds pages and assets and tolerates partial failures", async () => {
  let count = 0;
  const scan = await discoverMedia("example.com", async url => {
    count++;
    if (count === 2) throw Error("Failed page");
    return { url, mimeType: "text/html", buffer: Buffer.from(`<img src="/${count}.jpg">` + Array.from({ length: 20 }, (_, i) => `<a href="/gallery-${i}">Gallery</a>`).join("")) };
  });
  assert.equal(count, 4);
  assert.equal(scan.candidates.length, 3);
  assert.equal(scan.warnings.length, 1);
  const many = await discoverMedia("example.com", async url => ({ url, mimeType: "text/html", buffer: Buffer.from(Array.from({ length: 100 }, (_, i) => `<img src="/${i}.png">`).join("")) }));
  assert.equal(many.candidates.length, 40);
});

test("import tickets bind the exact discovered asset to owner, business and expiry", async () => {
  const ticket = { userId: "owner", businessId: "business", host: "example.com", pageUrl: "https://example.com/gallery", url: "https://cdn.example.net/photo.jpg", mediaType: "image" as const };
  const token = await signCandidate(ticket);
  assert.deepEqual(await readCandidate(token, "owner"), ticket);
  await assert.rejects(readCandidate(token, "another-owner"));
  await assert.rejects(readCandidate(token.slice(0, -4) + "abcd", "owner"));
  const expired = await new SignJWT(ticket).setProtectedHeader({ alg: "HS256" }).setAudience("website-media-import").setExpirationTime(1).sign(new TextEncoder().encode(process.env.JWT_SECRET || "campaignly-poc-dev-secret"));
  await assert.rejects(readCandidate(expired, "owner"));
});

test("redirects preserve host boundaries and response limits apply to streaming bodies", async () => {
  assert.equal(redirectMediaUrl("https://www.example.com/photo.png?w=200", new URL("https://example.com/a")).search, "?w=200");
  for (const location of ["https://other.com/photo.png", "https://127.0.0.1/photo.png", "https://user@example.com/a"])
    assert.throws(() => redirectMediaUrl(location, new URL("https://example.com/a")));
  async function* body() { yield Buffer.alloc(5); yield Buffer.alloc(6); }
  assert.equal((await readLimitedBody(body(), 11)).length, 11);
  await assert.rejects(readLimitedBody(body(), 10), /too large/);
  async function* broken() { yield Buffer.alloc(2); throw Error("interrupted"); }
  await assert.rejects(readLimitedBody(broken(), 10), /interrupted/);
});
