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
async function read(
  url: URL,
  signal: AbortSignal,
  redirects = 0,
): Promise<{ html: string; url: URL }> {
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
          Accept: "text/html",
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
              read(
                websiteUrl(
                  new URL(res.headers.location, url).href,
                  url.hostname,
                ),
                signal,
                redirects + 1,
              ),
            );
          } catch (e) {
            reject(e);
          }
          return;
        }
        if (
          status !== 200 ||
          !/^text\/html\b/i.test(res.headers["content-type"] || "")
        ) {
          res.destroy();
          reject(Error("Page unavailable"));
          return;
        }
        const parts: Buffer[] = [];
        let size = 0;
        res.on("error", reject);
        res.on("data", (part: Buffer) => {
          size += part.length;
          if (size > 750000) {
            res.destroy(Error("Too large"));
            return;
          }
          parts.push(part);
        });
        res.on("end", () =>
          resolve({ html: Buffer.concat(parts).toString("utf8"), url }),
        );
      },
    );
    req.on("error", reject);
  });
}

export function parseSite(html: string, url: URL) {
  let hidden = 0,
    text = "",
    title = "",
    tag = "",
    logo = "",
    colour = "";
  const links = new Set<string>();
  const skip = new Set(["script", "style", "noscript", "svg", "template"]);
  const parser = new Parser({
    onopentag(name, a) {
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
        (name === "a" && a.href) ||
        (name === "img" &&
          a.src &&
          /logo/i.test([a.alt, a.class, a.src].join(" ")))
      ) {
        try {
          const target = websiteUrl(
            new URL(name === "a" ? a.href : a.src, url).href,
            url.hostname,
          );
          if (
            name === "img" &&
            !logo &&
            /\.(png|jpg|jpeg|webp)$/i.test(target.pathname)
          )
            logo = target.href;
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
      if (skip.has(name)) hidden--;
      tag = "";
    },
    ontext(v) {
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
    logo,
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
