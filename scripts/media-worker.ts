import { loadEnvConfig } from "@next/env";
import { PrismaClient } from "@prisma/client";
import { hostname } from "node:os";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { runNextRender } from "../src/lib/services/render/worker";
import { ensureFfmpegPaths, isFfmpegAvailable } from "../src/lib/services/media/ffmpeg-runtime";

loadEnvConfig(process.cwd());
const db = new PrismaClient();
const shutdown = new AbortController();
process.on("SIGINT", () => shutdown.abort());
process.on("SIGTERM", () => shutdown.abort());
async function main() {
  if (process.env.VERCEL) throw Error("Run the media worker on a persistent FFmpeg host, not a serverless function.");
  const bins = await ensureFfmpegPaths();
  if (!bins.ffprobePath || !await isFfmpegAvailable()) throw Error("FFmpeg and FFprobe must be installed before starting the worker.");
  const workerId = `${hostname()}-${process.pid}-${randomUUID().slice(0, 8)}`;
  console.log("Media worker ready:", workerId);
  while (!shutdown.signal.aborted) {
    try {
      const worked = await runNextRender(db, workerId, shutdown.signal);
      if (process.argv.includes("--once")) break;
      if (!worked) await sleep(2000, undefined, { signal: shutdown.signal });
    } catch (error) {
      if (shutdown.signal.aborted) break;
      console.error("Worker cycle failed:", error instanceof Error ? error.message : "Unknown error");
      if (process.argv.includes("--once")) throw error;
      await sleep(5000, undefined, { signal: shutdown.signal }).catch(() => undefined);
    }
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => db.$disconnect());
