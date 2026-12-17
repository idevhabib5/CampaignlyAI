import { chromium } from "playwright-core";
import { websiteUrl } from "../onboarding/website";
import { createFetcher, type FetchResource } from "./network";
import { sampleDocument, measuredFonts } from "./sample";
import { prepareLogo, classify } from "./classify";
import { identitySchema, type Logo } from "./identity";

export async function extractBrand(input: string, fixture?: FetchResource) {
  const site = websiteUrl(input);
  const stop = AbortSignal.timeout(55000);
  const fetcher = fixture || createFetcher(stop);
  const browser = await chromium.launch({
    executablePath: process.env.BRAND_CHROMIUM_PATH || undefined,
    channel: process.env.BRAND_CHROMIUM_PATH ? undefined : "chrome",
    chromiumSandbox: true,
    headless: true,
    args: [
      "--disable-background-networking",
      "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
      "--host-resolver-rules=MAP * ~NOTFOUND",
    ],
  });
  const close = () => {
    void browser.close().catch(() => {});
  };
  stop.addEventListener("abort", close, { once: true });
  const pages: string[] = [],
    warnings: string[] = [],
    logos = new Map<string, Awaited<ReturnType<typeof prepareLogo>>>();
  const samples: ReturnType<typeof sampleDocument>["samples"] = [];
  const fonts: ReturnType<typeof sampleDocument>["fonts"] = {},
    design: Record<string, string> = {};
  const queue = [site.href],
    seen = new Set<string>(),
    attempted = new Set<string>();
  let reason = "";
  try {
    const context = await browser.newContext({
      serviceWorkers: "block",
      acceptDownloads: false,
      viewport: { width: 1366, height: 900 },
    });
    let page = await context.newPage();
    context.setDefaultTimeout(2000);
    context.on("page", (child) =>
      child.on("popup", (popup) => void popup.close().catch(() => {})),
    );
    await context.routeWebSocket("**/*", (ws) => ws.close());
    await context.route("**/*", async (route) => {
      const req = route.request(),
        kind = req.resourceType();
      try {
        if (
          req.method() !== "GET" ||
          req.frame() !== page.mainFrame() ||
          ![
            "document",
            "script",
            "stylesheet",
            "font",
            "image",
            "xhr",
            "fetch",
          ].includes(kind)
        )
          throw Error("Blocked resource");
        const target = new URL(req.url());
        if (["document", "xhr", "fetch"].includes(kind))
          websiteUrl(target.href, site.hostname);
        if (kind === "image" && !/logo|brand|icon|\.svg/i.test(target.href))
          return await route.abort();
        const r = await fetcher(target.href, kind);
        if (kind === "document" && !/^text\/html/i.test(r.type))
          throw Error("Expected a public HTML page");
        await route.fulfill({
          body: r.body,
          contentType: r.type,
          headers: {
            "Content-Security-Policy":
              "frame-src 'none'; object-src 'none'; worker-src 'none'; form-action 'none'; base-uri 'self'",
            ...(r.cors ? { "Access-Control-Allow-Origin": r.cors } : {}),
          },
        });
      } catch (error) {
        if (kind === "document" && !pages.length)
          reason = String(error).slice(0, 180);
        await route.abort().catch(() => {});
      }
    });
    const start = Date.now();
    while (queue.length && seen.size < 4 && Date.now() - start < 39000) {
      const url = queue.shift()!;
      if (seen.has(url)) continue;
      if (pages.length) {
        await page.close();
        page = await context.newPage();
      }
      seen.add(url);
      try {
        const response = await page.goto(url, {
          waitUntil: "domcontentloaded",
          timeout: 21000,
        });
        if (!response?.ok()) throw Error("Page unavailable");
        websiteUrl(page.url(), site.hostname);
        await page.evaluate(() =>
          Promise.race([
            document.fonts.ready.then(() => true),
            new Promise((r) => setTimeout(r, 4000)),
          ]),
        );
        await page.waitForTimeout(550);
        for (const mobile of pages.length ? [false] : [false, true]) {
          if (mobile) {
            await page.setViewportSize({ width: 390, height: 844 });
            await page.waitForTimeout(250);
          }
          // Function source is application code, never interpolated site data.
          const data = await page.evaluate<ReturnType<typeof sampleDocument>>(
            "(()=>{const __name=f=>f;return (" +
              sampleDocument.toString() +
              ")()})()",
          );
          if (!mobile) {
            pages.push(url);
            if (data.canonical)
              try {
                seen.add(websiteUrl(data.canonical, site.hostname).href);
              } catch {}
            for (const href of data.links) {
              try {
                const link = websiteUrl(href, site.hostname);
                if (!seen.has(link.href) && !queue.includes(link.href))
                  queue.push(link.href);
              } catch {}
            }
            queue.sort((a, b) => priority(a) - priority(b));
          }
          samples.push(...data.samples.slice(0, 400));
          await measuredFonts(page, data.fonts).catch(() =>
            warnings.push("Some fonts could only be read from CSS."),
          );
          for (const [role, f] of Object.entries(data.fonts)) {
            f.origin ||= "CSS stack only · rendered family unverified";
            const previous=fonts[role];
            if(!previous || (!previous.declared && f.declared) ||
              (previous.origin.includes("substitute") && f.origin==="Downloaded font" && previous.declared===f.declared))
              fonts[role]=f;
          }
          for (const [key, value] of Object.entries(data.design))
            design[key] ||= value.slice(0, 200);
          if (data.faces.length)
            design.loadedFonts = data.faces.join(", ").slice(0, 260);
          if (data.google) design.fontProvider = "Google Fonts";
          for (const item of data.logos) {
            if (
              logos.size >= 8 ||
              attempted.size >= 16 ||
              Date.now() - start > 44000
            )
              break;
            const normalized = new URL(item.url);
            if (/^\d+w$/.test(normalized.searchParams.get("format") || ""))
              normalized.searchParams.delete("format");
            const key = normalized.href + (item.inline ?? "");
            if (attempted.has(key)) continue;
            attempted.add(key);
            try {
              const bytes =
                item.inline !== undefined
                  ? await page
                      .locator('[data-brand-svg="' + Number(item.inline) + '"]')
                      .first()
                      .screenshot({ omitBackground: true, timeout: 1200 })
                  : (await fetcher(item.url, "image")).body;
              const result = await prepareLogo(bytes, item);
              if (result && !logos.has(result.hash)) {
                const duplicate = [...logos.values()].some(
                  (other) =>
                    other &&
                    result.signature.reduce(
                      (sum, n, i) => sum + Math.abs(n - other.signature[i]),
                      0,
                    ) /
                      result.signature.length <
                      9,
                );
                if (!duplicate) logos.set(result.hash, result);
              }
            } catch {
              continue;
            }
          }
          if (mobile) await page.setViewportSize({ width: 1366, height: 900 });
        }
      } catch (error) {
        if (!pages.length) throw Error(reason || String(error).slice(0, 180));
        warnings.push(
          "An internal page was unavailable. Results use the remaining pages.",
        );
      }
    }
  } finally {
    stop.removeEventListener("abort", close);
    await browser.close().catch(() => {});
  }
  const ranked = [...logos.values()]
    .filter((v) => !!v)
    .sort((a, b) => b.logo.confidence - a.logo.confidence);
  const candidates: Logo[] = ranked.slice(0, 5).map((v) => v.logo);
  if (!candidates.length)
    warnings.push(
      "No usable logo found. Upload your logo or try a direct image link. Other details are still available.",
    );
  if (ranked[0]?.color && ranked[0].logo.confidence > 0.55)
    samples.push({
      role: "primary",
      source: "Logo pixels",
      value: ranked[0].color,
      weight: 7,
    });
  const colors = classify(samples);
  const confidence =
    Math.round(
      (100 *
        ((colors.primary?.confidence || 0) +
          (colors.accent?.confidence || 0) +
          (candidates[0]?.confidence || 0) +
          (fonts.heading?.declared ? 1 : 0) +
          (fonts.body?.declared ? 1 : 0))) /
        5,
    ) / 100;
  return {
    identity: identitySchema.parse({
      site: site.href,
      pages,
      colors,
      fonts,
      design,
      confidence,
      warnings: [...new Set(warnings)].slice(0, 10),
    }),
    candidates,
  };
}
function priority(url: string) {
  const rank = ["about", "service", "product", "classes", "contact"].findIndex(
    (word) => url.toLowerCase().includes(word),
  );
  return rank < 0 ? 8 : rank;
}
