import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { extractBrand } from "./engine";
import { prepareLogo } from "./classify";
import { identitySchema, syncIdentity } from "./identity";
import { createFetcher, type FetchResource } from "./network";

const svg =
  '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="80"><rect width="180" height="60" fill="#a12524"/></svg>';
const site = "https://studio.example.com/";
test("Chromium measures dynamic content, tokens, repeated colours and SVG/PNG logos", async () => {
  const png = await sharp({
    create: { width: 128, height: 55, channels: 4, background: "#fff0" },
  })
    .composite([
      {
        input: Buffer.from(
          '<svg width="80" height="30"><rect width="80" height="30" fill="purple"/></svg>',
        ),
      },
    ])
    .png()
    .toBuffer();
  const html = `<style>:root{--brand-primary:#123abc;--secondary:#aa4422;--accent-color:#fa4300;--tweak-card-background-color:#fedcba}
  body{background:#eeeeee}button{background:#123abc;border-radius:14px}h1{font:700 32px MissingFont,Arial,sans-serif}</style>
  <link rel="icon" href="/icon.png"><header><a href="/"><img class="logo" src="https://assets.example.com/logo.svg"></a></header>
  <footer><img alt="logo" src="/logo.png"><img alt="partner logo" src="/partner.png"></footer>
  <a href="/about">About</a><a href="/products">Products</a><a href="https://other.example.com/services">Services</a>
  <main></main><script>setTimeout(()=>document.querySelector("main").innerHTML="<h1>Studio</h1><p>Welcome</p><button>Join</button>",60)</script>`;
  const fetcher: FetchResource = async (url, kind) => {
    if (url.endsWith("about")) throw Error("Offline");
    const body =
      kind === "document"
        ? Buffer.from(
            url.endsWith("products")
              ? html.replace("#123abc", "#222333")
              : html,
          )
        : url.endsWith("svg")
          ? Buffer.from(svg)
          : png;
    return {
      url,
      body,
      status: 200,
      type:
        kind === "document"
          ? "text/html"
          : url.endsWith("svg")
            ? "image/svg+xml"
            : "image/png",
    };
  };
  const { identity, candidates } = await extractBrand(site, fetcher);
  assert.deepEqual(identity.pages, [site, site + "products"]);
  assert.ok(identity.warnings.length);
  assert.equal(identity.colors.primary?.hex, "#123ABC");
  assert.equal(identity.colors.secondary?.hex, "#AA4422");
  assert.equal(identity.colors.accent?.hex, "#FA4300");
  assert.equal(identity.colors.background?.hex, "#EEEEEE");
  assert.equal(identity.fonts.heading?.size, "32px");
  assert.match(identity.fonts.heading!.origin, /substitute/);
  assert.equal(identity.design.buttonRadius, "14px");
  assert.match(candidates[0].source, /Header.*SVG/);
  assert.equal(candidates.length, 2);
  assert.match(candidates[1].source, /PNG/);
  const saved = syncIdentity(
    identity,
    "#123456",
    "#abcdef",
    "/uploads/logo.png",
  );
  const restored = identitySchema.parse(JSON.parse(JSON.stringify(saved)));
  assert.equal(restored.colors.primary?.source, "Manual");
  assert.deepEqual(restored.colors.accent?.rgb, [171, 205, 239]);
});
test("no logo or usable secondary page still yields styles without sampling advert photos", async () => {
  const { identity, candidates } = await extractBrand(site, async (url) => ({
    url,
    type: "text/html",
    status: 200,
    body: Buffer.from(
      '<p style="color:#335577">Text</p><aside class="advert"><img src="/hero-ad.jpg"></aside>',
    ),
  }));
  assert.equal(candidates.length, 0);
  assert.equal(identity.colors.body?.hex, "#335577");
  assert.equal(identity.colors.primary, undefined);
  assert.ok(identity.warnings.length);
});
test("reject private destinations and active SVGs", async () => {
  const fetcher = createFetcher(AbortSignal.timeout(1000));
  await assert.rejects(fetcher("https://127.0.0.1/", "document"));
  assert.equal(
    await prepareLogo(
      Buffer.from(svg.replace("</svg>", "<script>alert(1)</script></svg>")),
      { label: "Logo", url: site, score: 80 },
    ),
    undefined,
  );
});
