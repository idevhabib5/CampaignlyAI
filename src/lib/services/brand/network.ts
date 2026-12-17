import { get } from "node:https";
import robotsParser from "robots-parser";
import { setTimeout as wait } from "node:timers/promises";
import {
  mediaUrl,
  redirectMediaUrl,
  resolvePublicHost,
} from "../media/website-import";
import { readWebsiteBody } from "../onboarding/website";

export type Resource = {
  body: Buffer;
  type: string;
  status: number;
  url: string;
  cors?: string;
};
export type FetchResource = (url: string, kind: string) => Promise<Resource>;
const agent = "CampaignlyBrand";
export function createFetcher(stop: AbortSignal): FetchResource {
  const cache = new Map<string, Promise<Resource>>();
  const policies = new Map<string, Promise<ReturnType<typeof robotsParser>>>();
  let requests = 0,
    total = 0;
  const slots = new Map<string, number>();
  async function read(url: URL, kind: string, retry = true): Promise<Resource> {
    stop.throwIfAborted();
    if (++requests > 140 || total > 32 * 1024 ** 2)
      throw Error("Site request budget reached");
    const signal = AbortSignal.any([
      stop,
      AbortSignal.timeout(kind === "document" ? 15000 : 7500),
    ]);
    try {
      const address = await Promise.race([
        resolvePublicHost(url.hostname),
        wait(7500, null, { signal, ref: false }).then(() => {
          throw Error("DNS timeout");
        }),
      ]);
      const result = await new Promise<Resource>((resolve, reject) => {
        get(
          url,
          {
            signal,
            agent: false,
            family: 4,
            lookup: (_h, _o, cb) => cb(null, address, 4),
            headers: {
              "User-Agent": agent + "/1.0",
              "Accept-Encoding": "gzip, br, deflate",
              Accept: "*/*",
            },
          },
          (res) => {
            const status = res.statusCode || 0;
            const type = res.headers["content-type"] || "";
            if (status >= 300 && status < 400 && res.headers.location) {
              res.destroy();
              try {
                resolve({
                  url: redirectMediaUrl(res.headers.location, url).href,
                  status,
                  type,
                  body: Buffer.alloc(0),
                });
              } catch (e) {
                reject(e);
              }
              return;
            }
            const limit =
              kind === "robots" ? 512000 : kind === "image" ? 8388608 : 3145728;
            readWebsiteBody(
              res,
              res.headers["content-encoding"] || "",
              limit,
              signal,
            ).then((body) => {
              total += body.length;
              resolve({
                url: url.href,
                status,
                type,
                body,
                cors: res.headers["access-control-allow-origin"],
              });
            }, reject);
          },
        ).on("error", reject);
      });
      if ([502, 503, 504].includes(result.status))
        throw Error("Temporarily unavailable");
      return result;
    } catch (error) {
      if (
        !retry ||
        stop.aborted ||
        !/timeout|abort|temporarily|ECONNRESET|EAI_AGAIN/i.test(String(error))
      )
        throw error;
      await wait(350, undefined, { signal: stop });
      return read(url, kind, false);
    }
  }
  async function rules(origin: string) {
    let url = new URL("/robots.txt", origin);
    for (let i = 0; i < 3; i++) {
      const r = await read(url, "robots");
      if (r.status >= 300 && r.status < 400) {
        url = mediaUrl(r.url);
        continue;
      }
      if (![200, 404, 410].includes(r.status))
        throw Error("Website access restrictions prevented analysis.");
      return robotsParser(
        origin + "/robots.txt",
        r.status === 200 ? r.body.toString() : "",
      );
    }
    throw Error("Could not verify website access rules.");
  }
  async function load(raw: string, kind: string) {
    let url = mediaUrl(raw);
    for (let i = 0; i < 4; i++) {
      if (!policies.has(url.origin)) {
        if (policies.size >= 16) throw Error("Too many asset origins");
        policies.set(url.origin, rules(url.origin));
      }
      const policy = await policies.get(url.origin)!;
      if (policy.isAllowed(url.href, agent) === false)
        throw Error("Website robots.txt disallows this address.");
      const now = Date.now(),
        slot = Math.max(now, slots.get(url.origin) || 0);
      slots.set(
        url.origin,
        slot + Math.max(65, (policy.getCrawlDelay(agent) || 0) * 1000),
      );
      if (slot - now > 15000)
        throw Error("Site crawl delay exceeds time budget");
      await wait(slot - now, undefined, { signal: stop });
      const r = await read(url, kind);
      if (r.status >= 300 && r.status < 400) {
        url = mediaUrl(r.url);
        continue;
      }
      if (r.status !== 200) throw Error("Website returned HTTP " + r.status);
      return r;
    }
    throw Error("Too many redirects");
  }
  return (url, kind) => {
    const key = kind + " " + url;
    if (!cache.has(key)) {
      if (cache.size >= 220)
        return Promise.reject(Error("Resource limit reached"));
      cache.set(key, load(url, kind));
    }
    return cache.get(key)!;
  };
}
