import { lookup } from "node:dns/promises";
import { get } from "node:https";
import { Writable, type Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGunzip, createInflate, createBrotliDecompress } from "node:zlib";
import { setTimeout as delay } from "node:timers/promises";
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

class PageError extends Error {
  constructor(message: string, readonly transient = false) { super(message); }
}

export function websiteFailure(error: unknown) {
  if (error instanceof PageError) return error;
  const { code, name } = error as NodeJS.ErrnoException ?? {};
  if (name === "AbortError" || name === "TimeoutError" || code === "ETIMEDOUT")
    return new PageError("The website took too long to respond. Try again in a moment.", true);
  if (code === "ENOTFOUND" || code === "EAI_AGAIN")
    return new PageError("DNS lookup failed. Check the website address and try again.", code === "EAI_AGAIN");
  if (code && ["ECONNRESET", "ECONNREFUSED", "EPIPE", "ERR_STREAM_PREMATURE_CLOSE", "ENETUNREACH"].includes(code))
    return new PageError("The connection to the website failed. Try again shortly.", true);
  if (code && /CERT|TLS|SSL/.test(code)) return new PageError("The website’s HTTPS certificate or secure connection could not be verified.");
  if (error instanceof Error && /Unsupported|Invalid URL/.test(error.message))
    return new PageError("Enter a public business website that stays on the same domain.");
  return new PageError("Could not read the website. Check the address or enter your details manually.");
}

export async function readWebsiteBody(source: Readable, encoding: string, limit: number, signal: AbortSignal) {
  const parts: Buffer[] = [];
  let size = 0;
  const sink = new Writable({
    write(chunk: Buffer, _encoding, done) {
      size += chunk.length;
      if (size > limit) return done(new PageError("The website response exceeds the size limit. Try a smaller page."));
      parts.push(chunk);
      done();
    },
  });
  const decoder = encoding === "gzip" ? createGunzip() : encoding === "br" ? createBrotliDecompress() :
    encoding === "deflate" ? createInflate() : null;
  if (decoder) await pipeline(source, decoder, sink, { signal });
  else if (!encoding || encoding === "identity") await pipeline(source, sink, { signal });
  else {
    source.destroy();
    throw new PageError("The website uses an unsupported compression format.");
  }
  return Buffer.concat(parts);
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
          "Accept-Encoding": "gzip, deflate, br",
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
          reject(status === 200 ? new PageError("This address did not return an HTML webpage.") :
            new PageError(`The website returned HTTP ${status}. Check the address or try again later.`, [408, 500, 502, 503, 504].includes(status)));
          return;
        }
        readWebsiteBody(res, res.headers["content-encoding"]?.trim().toLowerCase() || "",
          image ? 8 * 1024 * 1024 : 750000, signal)
          .then(buffer => resolve({ buffer, url, image }), reject);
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
export async function discoverWebsite(input: string, fetchPage = read, warnings: string[] = []) {
  const first = websiteUrl(input);
  const pages: ReturnType<typeof parseSite>[] = [];
  const seen = new Set<string>();
  const queue = [first.href];
  const until = Date.now() + 47000;
  let partial = false;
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
      const url = websiteUrl(href, first.hostname);
      const page = await (async () => {
        for (let attempt = 0; ; attempt++) {
          const remaining = until - Date.now();
          if (remaining <= 0) throw new DOMException("Deadline exceeded", "TimeoutError");
          try {
            return await fetchPage(url, AbortSignal.timeout(Math.min(15000, remaining)));
          } catch (error) {
            const failure = websiteFailure(error);
            const wait = 300 * 2 ** attempt;
            if (!failure.transient || attempt >= 2 || Date.now() + wait >= until) throw failure;
            await delay(wait);
          }
        }
      })();
      const parsed = parseSite(page.html, page.url);
      pages.push(parsed);
      for (const link of parsed.links)
        if (!seen.has(link) && !queue.includes(link) && queue.length < 50)
          queue.push(link);
    } catch (error) {
      if (!pages.length) throw websiteFailure(error);
      partial = true;
    }
  }
  if (partial) warnings.push("Some pages could not be read. Review the imported details and complete any missing fields.");
  return pages;
}
