import assert from "node:assert/strict";
import { test } from "node:test";
import { initialDraft, mergeSuggestions, draftSchema } from "./profile";
import {
  websiteUrl,
  publicAddress,
  discoverWebsite,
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
  const pages = await discoverWebsite("example.com", async (url) => {
    if (++count === 2) throw Error("unavailable");
    return { url, html: links };
  });
  assert.equal(count, 6);
  assert.equal(pages.length, 5);
});
test("stops once the homepage answers all discovery questions", async () => {
  const pages = await discoverWebsite("example.com", async (url) => ({
    url,
    html: "Welcome. Classes on Park Road. Monday prices $25." + links,
  }));
  assert.equal(pages.length, 1);
});
