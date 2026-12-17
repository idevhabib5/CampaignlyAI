import { randomBytes } from "node:crypto";
import { lookup } from "node:dns/promises";
import { get } from "node:https";
import { Parser } from "htmlparser2";
import { SignJWT, jwtVerify } from "jose";
import { z } from "zod";
import { publicAddress, websiteUrl } from "../onboarding/website";

export function mediaUrl(raw: string, base?: URL) {
  const url = new URL(raw, base);
  websiteUrl(url.href); // Apply the same hostname, credential and port restrictions.
  url.protocol = "https:";
  url.hash = "";
  if (url.href.length > 1500) throw Error("Media URL is too long.");
  return url; // CDN transformation/signature query strings must survive.
}

export async function resolvePublicHost(host: string, resolve: (host: string) => Promise<Array<{ address: string }>> = host => lookup(host, { family: 4, all: true })) {
  const addresses = await resolve(host);
  if (!addresses.length || addresses.some(record => !publicAddress(record.address))) throw Error("Unsupported destination.");
  return addresses[0].address;
}

export function redirectMediaUrl(location: string, current: URL) {
  const target = mediaUrl(location, current);
  if (target.hostname.replace(/^www\./, "") !== current.hostname.replace(/^www\./, "")) throw Error("Cross-host redirect rejected.");
  return target;
}

export async function readLimitedBody(stream: AsyncIterable<Uint8Array>, limit: number) {
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of stream) {
    bytes += chunk.length;
    if (bytes > limit) throw Error("Resource is too large.");
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

export async function downloadPublic(url: URL, kind: "page" | "media", signal: AbortSignal, redirects = 0): Promise<{ buffer: Buffer; url: URL; mimeType: string }> {
  mediaUrl(url.href);
  signal.throwIfAborted();
  // Cancel DNS waiting too; pin the checked address to the TLS request.
  const address = await new Promise<string>((resolve, reject) => {
    const abort = () => reject(Error("Download timed out."));
    signal.addEventListener("abort", abort, { once: true });
    resolvePublicHost(url.hostname).then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
  });
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const request = get(url, { signal, agent: false, family: 4,
      lookup: (_host, _options, cb) => cb(null, address, 4),
      headers: { "User-Agent": "CampaignlyMedia/1.0", "Accept-Encoding": "identity", Accept: kind === "page" ? "text/html" : "image/jpeg,image/png,image/webp,video/mp4,video/webm" },
    }, response => {
      const status = response.statusCode || 0;
      if (status >= 300 && status < 400 && response.headers.location && redirects < 2) {
        response.destroy();
        try {
          const target = redirectMediaUrl(response.headers.location, url);
          resolve(downloadPublic(target, kind, signal, redirects + 1));
        } catch (error) { reject(error); }
        return;
      }
      const mimeType = (response.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
      const limit = kind === "page" ? 750000 : 25 * 1024 * 1024;
      if (status !== 200 || (kind === "page" ? mimeType !== "text/html" : !/^(image\/(jpeg|png|webp)|video\/(mp4|webm)|application\/octet-stream)$/.test(mimeType)) || Number(response.headers["content-length"]) > limit || ![undefined, "identity"].includes(response.headers["content-encoding"])) {
        response.destroy(); reject(Error("Unsupported, unavailable or oversized resource.")); return;
      }
      readLimitedBody(response, limit).then(buffer => resolve({ buffer, url, mimeType }), error => {
        response.destroy(); reject(error);
      });
    });
    request.on("error", reject);
  });
}

export type Candidate = { url: string; pageUrl: string; mediaType: "image" | "video"; label: string; externalHost: boolean };
export function parseMediaPage(html: string, page: URL) {
  const candidates = new Map<string, Candidate>();
  const links = new Set<string>();
  let videoDepth = 0;
  const add = (raw: string | undefined, mediaType: "image" | "video", label = "") => {
    if (!raw || candidates.size >= 40) return;
    try {
      const url = mediaUrl(raw, page);
      if (/\.(svg|gif|ico|m3u8|mpd)$/i.test(url.pathname) || /(?:pixel|tracking|spacer|favicon)/i.test(url.pathname)) return;
      candidates.set(url.href, { url: url.href, pageUrl: page.href, mediaType, label: label.slice(0, 150), externalHost: url.hostname.replace(/^www\./, "") !== page.hostname.replace(/^www\./, "") });
    } catch { /* Ignore unsupported links and inline data. */ }
  };
  const srcset = (value: string | undefined, label: string) => {
    if (value && !value.includes("data:")) for (const entry of value.split(",").slice(0, 8)) add(entry.trim().split(/\s+/)[0], "image", label);
  };
  new Parser({ onopentag(name, a) {
    if (name === "video") { videoDepth++; add(a.src, "video", a.title); }
    if (name === "img") {
      if ((a.width && Number(a.width) < 32) || (a.height && Number(a.height) < 32)) return;
      add(a["data-src"] || a.src, "image", a.alt);
      srcset(a.srcset || a["data-srcset"], a.alt || "");
    }
    if (name === "source") {
      if (videoDepth && (!a.type || /^video\/(mp4|webm)$/.test(a.type))) add(a.src, "video");
      else if (!videoDepth) srcset(a.srcset, "");
    }
    if (name === "meta") {
      const key = a.property || a.name || "";
      if (/^(og:image(:url|:secure_url)?|twitter:image)$/.test(key)) add(a.content, "image");
      if (/^og:video(:url|:secure_url)?$/.test(key) && /\.(mp4|webm)(\?|$)/i.test(a.content || "")) add(a.content, "video");
    }
    if (name === "a" && a.href) {
      if (/\.(mp4|webm)(\?|$)/i.test(a.href)) add(a.href, "video");
      try {
        const target = websiteUrl(new URL(a.href, page).href, page.hostname);
        if (/about|gallery|service|product|portfolio|menu|offer/i.test(target.pathname) && links.size < 30) links.add(target.href);
      } catch { /* Crawl only this business's own pages. */ }
    }
  }, onclosetag(name) { if (name === "video") videoDepth = Math.max(0, videoDepth - 1); } }).end(html);
  return { candidates: [...candidates.values()], links: [...links] };
}

export async function discoverMedia(website: string, fetcher = downloadPublic) {
  const root = websiteUrl(website);
  const queue = [root.href], seen = new Set<string>(), candidates = new Map<string, Candidate>();
  const warnings: string[] = [];
  const signal = AbortSignal.timeout(20000);
  while (queue.length && seen.size < 4 && candidates.size < 40 && !signal.aborted) {
    const next = queue.shift()!;
    if (seen.has(next)) continue;
    seen.add(next);
    try {
      const page = await fetcher(websiteUrl(next, root.hostname), "page", AbortSignal.any([signal, AbortSignal.timeout(6000)]));
      websiteUrl(page.url.href, root.hostname);
      const parsed = parseMediaPage(page.buffer.toString("utf8"), page.url);
      for (const candidate of parsed.candidates) if (candidates.size < 40 && !candidates.has(candidate.url)) candidates.set(candidate.url, candidate);
      for (const link of parsed.links) if (!seen.has(link) && !queue.includes(link) && queue.length < 30) queue.push(link);
    } catch {
      warnings.push("A website page could not be read.");
    }
  }
  if (signal.aborted) warnings.push("The scan reached its time limit; showing available results.");
  return { candidates: [...candidates.values()], pagesScanned: seen.size, warnings: [...new Set(warnings)] };
}

const ticketSchema = z.object({ userId: z.string(), businessId: z.string(), host: z.string(), url: z.string().max(1500), pageUrl: z.string().max(1500), mediaType: z.enum(["image", "video"]) });
export type ImportTicket = z.infer<typeof ticketSchema>;
// Without a configured shared secret, local selections remain valid only in this
// process. Never sign import capabilities with a publicly known fallback key.
const localTicketKey = randomBytes(32);
const ticketKey = () => process.env.JWT_SECRET?.trim() ? new TextEncoder().encode(process.env.JWT_SECRET.trim()) : localTicketKey;
export function signCandidate(ticket: ImportTicket) {
  return new SignJWT(ticket).setProtectedHeader({ alg: "HS256" }).setAudience("website-media-import").setIssuedAt().setExpirationTime("15m").sign(ticketKey());
}
export async function readCandidate(token: string, userId: string) {
  try {
    const { payload } = await jwtVerify(token, ticketKey(), { algorithms: ["HS256"], audience: "website-media-import" });
    const ticket = ticketSchema.parse(payload);
    if (ticket.userId !== userId) throw Error();
    websiteUrl(ticket.pageUrl, ticket.host);
    mediaUrl(ticket.url);
    return ticket;
  } catch { throw Error("This media selection is invalid or expired. Scan your website again."); }
}
