import assert from "node:assert/strict";
import { test } from "node:test";
import { Readable } from "node:stream";
import { gzipSync, brotliCompressSync, deflateSync } from "node:zlib";
import { initialDraft, mergeSuggestions, draftSchema } from "./profile";
import {
  websiteUrl,
  publicAddress,
  discoverWebsite,
  readWebsiteBody,
  parseSite,
} from "./website";

test("refresh replaces stale suggestions and preserves owner and saved data", () => {
  const d = initialDraft({ businessName: "Acme" });
  d.sources.location = "You";
  d.form.location = "Sydney";
  const reviewed = mergeSuggestions(
    d,
    {
      businessName: "Incorrect",
      location: "Perth",
      industry: "Invalid",
      services: "Classes",
    },
    {},
    ["Check price"],
  );
  assert.equal(reviewed.form.businessName, "Acme");
  assert.equal(reviewed.form.location, "Sydney");
  assert.equal(reviewed.form.industry, "");
  assert.equal(reviewed.form.services, "Classes");
  const refreshed = mergeSuggestions(reviewed, {}, {}, []);
  assert.equal(refreshed.form.services, "");
  assert.equal(refreshed.form.location, "Sydney");
  assert.deepEqual(refreshed.warnings, []);
  assert.ok(draftSchema.safeParse(refreshed).success);
  assert.ok(!draftSchema.safeParse({ ...d, step: 3 }).success);
});

test("website boundaries and URL normalization", () => {
  assert.equal(
    websiteUrl("http://www.example.com/path?q=1#anchor", "example.com").href,
    "https://www.example.com/path",
  );
  for (const url of [
    "other.example.com",
    "127.0.0.1",
    "localhost",
    "https://user@example.com",
    "example.com:8080",
  ])
    assert.throws(() => websiteUrl(url, "example.com"));
  for (const ip of [
    "127.0.0.1",
    "10.0.0.2",
    "169.254.169.254",
    "::1",
    "192.168.1.1",
  ])
    assert.equal(publicAddress(ip), false);
  assert.ok(publicAddress("1.1.1.1"));
});

test("extracts brand clues and relevant links without scripts", () => {
  const p = parseSite(
    '<title>Studio</title><meta name="theme-color" content="#abcdef"><script>secret</script><img src="/logo.png"><a href="/services">Work</a><a href="https://elsewhere.com/about">Other</a>',
    websiteUrl("example.com"),
  );
  assert.equal(p.title, "Studio");
  assert.equal(p.colour, "#abcdef");
  assert.equal(p.logo, "https://example.com/logo.png");
  assert.doesNotMatch(p.text, /secret/);
  assert.deepEqual(p.links, ["https://example.com/services"]);
});

const links = Array.from(
  { length: 9 },
  (_, i) => '<a href="/services-' + i + '">Learn</a>',
).join("");
test("limits discovery to six attempts even with partial failures", async () => {
  let count = 0;
  const warnings: string[] = [];
  const pages = await discoverWebsite("example.com", async (url) => {
    if (++count === 2) throw Error("unavailable");
    return { url, html: links };
  }, warnings);
  assert.match(warnings[0], /Some pages/);
  assert.equal(count, 6);
  assert.equal(pages.length, 5);
});
test("temporary timeouts recover on the third attempt", async () => {
  let calls = 0;
  const pages = await discoverWebsite("example.com", async url => {
    if (++calls < 3) throw new DOMException("Timed out", "TimeoutError");
    return { url, html: "<title>Recovered</title>" };
  });
  assert.equal(pages[0].title, "Recovered");
  assert.equal(calls, 3);
});
test("permanent DNS failures give a specific message without retrying", async () => {
  let calls = 0;
  await assert.rejects(discoverWebsite("example.com", async () => {
    calls++;
    throw Object.assign(Error("lookup"), { code: "ENOTFOUND" });
  }), /DNS lookup failed/);
  assert.equal(calls, 1);
});
test("compression preserves HTML and applies the limit after decompression", async () => {
  const html = Buffer.from("<p>" + "example".repeat(500) + "</p>");
  for (const [encoding, bytes] of [["gzip", gzipSync(html)], ["br", brotliCompressSync(html)], ["deflate", deflateSync(html)]] as const) {
    const read = (limit: number) => readWebsiteBody(Readable.from([bytes]), encoding, limit, new AbortController().signal);
    assert.deepEqual(await read(html.length), html);
    await assert.rejects(read(100), /size limit/);
  }
});
test("stops once the homepage answers all discovery questions", async () => {
  const pages = await discoverWebsite("example.com", async (url) => ({
    url,
    html: "Welcome. Classes on Park Road. Monday prices $25." + links,
  }));
  assert.equal(pages.length, 1);
});
import { readStoredDraft, workspaceSchema } from "./workspace";

test("distinguishes missing, valid and corrupt saved drafts without throwing", () => {
  const draft = initialDraft();
  assert.deepEqual(readStoredDraft(null), { draft: null, invalidDraft: false });
  assert.deepEqual(readStoredDraft(JSON.stringify(draft)), {
    draft,
    invalidDraft: false,
  });
  for (const raw of ["{", "", "null", '{"step":1}', '{"form":{}}']) {
    assert.deepEqual(readStoredDraft(raw), { draft: null, invalidDraft: true });
  }
});
test("workspace accepts new and returning users and rejects incomplete payloads", () => {
  const empty = {
    business: null,
    draft: null,
    ad: null,
    confirmed: false,
    removed: false,
  };
  assert.ok(workspaceSchema.safeParse(empty).success);
  assert.ok(
    workspaceSchema.safeParse({
      ...empty,
      business: {
        businessName: "Acme",
        industry: "Fitness",
        category: null,
        onboardingComplete: false,
      },
    }).success,
  );
  assert.ok(!workspaceSchema.safeParse({}).success);
  assert.ok(!workspaceSchema.safeParse({ ...empty, confirmed: true }).success);
  assert.ok(
    !workspaceSchema.safeParse({ ...empty, draft: { step: 1 } }).success,
  );
});
test("website logos prefer structured branding over icons, without external images", () => {
  const site = parseSite(
    '<link rel="icon" href="/small.png"><script type="application/ld+json">{"@graph":[{"logo":{"url":"/brand.png"}}]}</script><img src="https://elsewhere.com/logo.png">',
    websiteUrl("example.com"),
  );
  assert.deepEqual(site.logos, [
    "https://example.com/brand.png",
    "https://example.com/small.png",
  ]);
  assert.equal(site.text, "");
});
test("website icons can supply a logo when there is no logo img", () => {
  const site = parseSite(
    '<link rel="icon" href="/icon.svg"><link rel="apple-touch-icon" href="/logo.png">',
    websiteUrl("example.com"),
  );
  assert.equal(site.logo, "https://example.com/logo.png");
});
