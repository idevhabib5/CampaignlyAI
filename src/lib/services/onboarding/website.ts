import { lookup } from "node:dns/promises";
import { get } from "node:https";
import { isIP } from "node:net";
import ipaddr from "ipaddr.js";
import { Parser } from "htmlparser2";

export function publicAddress(ip: string) {
  return (
    isIP(ip) === 4 &&
    ipaddr.parse(ip).range() === "unicast" &&
    !ip.startsWith("168.63.129.")
  );
}
export function websiteUrl(input: string, host?: string) {
  const url = new URL(input.includes("://") ? input : "https://" + input);
  if (
    !["https:", "http:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.port ||
    !url.hostname.includes(".") ||
    isIP(url.hostname) ||
    url.href.length > 1500 ||
    url.hostname.endsWith(".") ||
    url.hostname.includes(":") ||
    url.hostname.endsWith(".local") ||
    url.hostname.endsWith(".internal") ||
    (host && url.hostname.replace(/^www\./, "") !== host.replace(/^www\./, ""))
  )
    throw Error("Unsupported website");
  url.protocol = "https:";
  url.hash = "";
  url.search = "";
  return url;
}

// Keep the original host and certificate check, but connect only to the
// public address we checked. Recheck every redirect before connecting.
async function readResource(
  url: URL,
  signal: AbortSignal,
  allowImage: boolean,
  redirects = 0,
): Promise<{ buffer: Buffer; url: URL; image: boolean }> {
  signal.throwIfAborted();
  const records = await Promise.race([
    lookup(url.hostname, { family: 4, all: true }),
    new Promise<never>((_, reject) =>
      signal.addEventListener("abort", () => reject(signal.reason), {
        once: true,
      }),
    ),
  ]);
  if (!records.length || records.some((r) => !publicAddress(r.address)))
    throw Error("Unsupported destination");
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const req = get(
      url,
      {
        signal,
        agent: false,
        family: 4,
        lookup: (_host, _opts, cb) => cb(null, records[0].address, 4),
        headers: {
          "User-Agent": "CampaignlyProfile/1.0",
          Accept: allowImage
            ? "image/png,image/jpeg,image/webp,text/html"
            : "text/html",
          "Accept-Encoding": "identity",
        },
      },
      (res) => {
        const status = res.statusCode || 0;
        if (
          status >= 300 &&
          status < 400 &&
          res.headers.location &&
          redirects < 2
        ) {
          res.destroy();
          try {
            resolve(
              readResource(
                websiteUrl(
                  new URL(res.headers.location, url).href,
                  url.hostname,
                ),
                signal,
                allowImage,
                redirects + 1,
              ),
            );
          } catch (e) {
            reject(e);
          }
          return;
        }
        const mime = res.headers["content-type"] || "";
        const image = allowImage && /^image\/(png|jpeg|webp)\b/i.test(mime);
        if (status !== 200 || (!image && !/^text\/html\b/i.test(mime))) {
          res.destroy();
          reject(Error("Page unavailable"));
          return;
        }
        const parts: Buffer[] = [];
        let size = 0;
        res.on("error", reject);
        res.on("data", (part: Buffer) => {
          size += part.length;
          if (size > (image ? 8 * 1024 * 1024 : 750000)) {
            res.destroy(Error("Too large"));
            return;
          }
          parts.push(part);
        });
        res.on("end", () =>
          resolve({ buffer: Buffer.concat(parts), url, image }),
        );
      },
    );
    req.on("error", reject);
  });
}

async function read(url: URL, signal: AbortSignal) {
  const page = await readResource(url, signal, false);
  return { url: page.url, html: page.buffer.toString("utf8") };
}

export async function findWebsiteLogo(input: string) {
  const signal = AbortSignal.timeout(15000);
  const first = await readResource(websiteUrl(input.trim()), signal, true);
  if (first.image) return first;
  const page = parseSite(first.buffer.toString("utf8"), first.url);
  for (const candidate of page.logos.slice(0, 3)) {
    try {
      const result = await readResource(
        websiteUrl(candidate, first.url.hostname),
        signal,
        true,
      );
      if (result.image) return result;
    } catch {
      signal.throwIfAborted();
    }
  }
  throw Error("No usable logo");
}

export function parseSite(html: string, url: URL) {
  let hidden = 0,
    text = "",
    title = "",
    tag = "",
    structured = "",
    inJson = false,
    colour = "";
  const links = new Set<string>();
  const logos = new Set<string>(),
    icons = new Set<string>();
  function addLogo(raw: unknown, icon = false) {
    if (typeof raw !== "string" || !raw.trim()) return;
    try {
      const image = websiteUrl(new URL(raw, url).href, url.hostname);
      if (
        image.href.length <= 1000 &&
        image.href !== url.href &&
        !/\.(svg|ico)$/i.test(image.pathname)
      )
        (icon ? icons : logos).add(image.href);
    } catch {
      /* Unsupported or external asset. */
    }
  }

  const skip = new Set(["script", "style", "noscript", "svg", "template"]);
  const parser = new Parser({
    onopentag(name, a) {
      if (name === "script" && !hidden && a.type === "application/ld+json") {
        inJson = true;
        structured = "";
      }
      if (skip.has(name)) hidden++;
      tag = name;
      if (hidden) return;
      if (name === "meta" && a.name === "description")
        text += " " + (a.content || "");
      if (
        name === "meta" &&
        a.name === "theme-color" &&
        /^#[a-f0-9]{6}$/i.test(a.content)
      )
        colour = a.content;
      if (
        name === "link" &&
        /(?:^|\s)(apple-touch-icon|icon)(?:\s|$)/i.test(a.rel)
      )
        addLogo(a.href, true);
      if (name === "meta" && /^(og:logo|logo)$/i.test(a.property || a.itemprop))
        addLogo(a.content);
      if (
        name === "img" &&
        /logo/i.test([a.alt, a.class, a.src, a.itemprop].join(" "))
      ) {
        const src = a["data-src"] || a.src;
        if (src?.startsWith("/_next/image?"))
          addLogo(new URL(src, url).searchParams.get("url"));
        else addLogo(src);
      }
      if (name === "a" && a.href) {
        try {
          const target = websiteUrl(new URL(a.href, url).href, url.hostname);
          if (
            name === "a" &&
            /about|contact|services|pricing|prices|faq|location|menu|offers|products/i.test(
              target.pathname,
            )
          )
            links.add(target.href);
        } catch {
          /* Skip external and non-web links. */
        }
      }
    },
    onclosetag(name) {
      if (name === "script" && inJson) {
        inJson = false;
        try {
          const data = JSON.parse(structured);
          const entries = Array.isArray(data)
            ? data
            : [
                data,
                ...(Array.isArray(data?.["@graph"]) ? data["@graph"] : []),
              ];
          for (const entry of entries)
            addLogo(entry?.logo?.url ?? entry?.logo?.contentUrl ?? entry?.logo);
        } catch {
          /* Ignore malformed metadata. */
        }
      }
      if (skip.has(name)) hidden--;
      tag = "";
    },
    ontext(v) {
      if (inJson && structured.length < 64000) structured += v;
      if (!hidden) {
        if (tag === "title") title += v;
        else if (text.length < 18000) text += " " + v;
      }
    },
  });
  parser.end(html);
  return {
    url: url.href,
    title: title.trim().slice(0, 180),
    text: text.replace(/\s+/g, " ").trim().slice(0, 4000),
    links: [...links],
    logo: [...logos, ...icons][0] || "",
    logos: [...new Set([...logos, ...icons])],
    colour,
  };
}
export async function discoverWebsite(input: string, fetchPage = read) {
  const first = websiteUrl(input);
  const pages: ReturnType<typeof parseSite>[] = [];
  const seen = new Set<string>();
  const queue = [first.href];
  const until = Date.now() + 20000;
  while (queue.length && seen.size < 6 && Date.now() < until) {
    const content = pages.map((p) => p.text).join(" ");
    const missing = [
      [/about|welcome|our story/i, /about/i],
      [/services|classes|products|menu/i, /service|menu|product/i],
      [/address|located|visit us|street|road/i, /location|contact/i],
      [/[$£€]\s*\d|pricing|prices/i, /pric|offer/i],
      [/hours|open daily|monday/i, /faq|contact/i],
    ].filter(([pattern]) => !pattern.test(content));
    const idx = pages.length
      ? queue.findIndex((h) =>
          missing.some(([, pattern]) => pattern.test(new URL(h).pathname)),
        )
      : 0;
    if (idx < 0) break;
    const [href] = queue.splice(idx, 1);
    seen.add(href);
    try {
      const page = await fetchPage(
        websiteUrl(href, first.hostname),
        AbortSignal.timeout(Math.min(5500, Math.max(1, until - Date.now()))),
      );
      const parsed = parseSite(page.html, page.url);
      pages.push(parsed);
      for (const link of parsed.links)
        if (!seen.has(link) && !queue.includes(link) && queue.length < 50)
          queue.push(link);
    } catch {
      if (!pages.length) throw Error("Website unavailable");
    }
  }
  return pages;
}
