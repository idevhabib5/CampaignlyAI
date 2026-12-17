import { mkdir, writeFile, unlink, readFile } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { randomBytes } from "node:crypto";
import { ensureFfmpegPaths } from "./ffmpeg-runtime";
export { ensureFfmpegPaths, isFfmpegAvailable } from "./ffmpeg-runtime";
import { inspectMedia } from "./inspect";
import ffmpeg from "fluent-ffmpeg";
import { putObject, makeStorageKey } from "./storage";
import type { BrandKit } from "./image";

async function withTempFiles(
  inputBuffer: Buffer,
  ext: string,
  run: (inputPath: string, outputPath: string) => Promise<void>
): Promise<Buffer> {
  await ensureFfmpegPaths();
  const id = randomBytes(8).toString("hex");
  const dir = path.join(tmpdir(), "campaignly-media");
  await mkdir(dir, { recursive: true });
  const inputPath = path.join(dir, `${id}-in.${ext}`);
  const outputPath = path.join(dir, `${id}-out.mp4`);
  await writeFile(inputPath, inputBuffer);
  try {
    await run(inputPath, outputPath);
    return await readFile(outputPath);
  } finally {
    await unlink(inputPath).catch(() => undefined);
    await unlink(outputPath).catch(() => undefined);
  }
}

function runFfmpeg(build: (cmd: ffmpeg.FfmpegCommand) => ffmpeg.FfmpegCommand): Promise<void> {
  return new Promise((resolve, reject) => {
    const cmd = build(ffmpeg({ timeout: 120 }));
    cmd
      .on("end", () => resolve())
      .on("error", (err: Error) => reject(err))
      .run();
  });
}

export async function trimVideo(input: {
  buffer: Buffer;
  userId: string;
  filename: string;
  startSec: number;
  endSec: number;
}): Promise<{ url: string; storageKey: string; durationSec: number; width: number; height: number }> {
  const start = Math.max(0, input.startSec);
  const duration = Math.max(0.5, input.endSec - start);
  const out = await withTempFiles(input.buffer, "mp4", async (inPath, outPath) => {
    await runFfmpeg((cmd) =>
      cmd
        .input(inPath)
        .setStartTime(start)
        .setDuration(duration)
        .outputOptions(["-c:v libx264", "-c:a aac", "-movflags +faststart"])
        .output(outPath)
    );
  });
  const key = makeStorageKey(input.userId, `trim-${input.filename}.mp4`);
  const metadata = await inspectMedia(out, false);
  const stored = await putObject({ key, body: out, contentType: "video/mp4" });
  return {
    url: stored.url,
    storageKey: stored.storageKey,
    durationSec: metadata.durationSec!,
    width: metadata.width,
    height: metadata.height,
  };
}

export async function resizeVideo(input: {
  buffer: Buffer;
  userId: string;
  filename: string;
  width: number;
  height: number;
}): Promise<{ url: string; storageKey: string; durationSec: number; width: number; height: number }> {
  const out = await withTempFiles(input.buffer, "mp4", async (inPath, outPath) => {
    await runFfmpeg((cmd) =>
      cmd
        .input(inPath)
        .videoFilters([
          `scale=${input.width}:${input.height}:force_original_aspect_ratio=increase`,
          `crop=${input.width}:${input.height}`,
        ])
        .outputOptions(["-c:v libx264", "-c:a aac", "-movflags +faststart"])
        .output(outPath)
    );
  });
  const key = makeStorageKey(input.userId, `vresize-${input.width}x${input.height}-${input.filename}.mp4`);
  const metadata = await inspectMedia(out, false);
  const stored = await putObject({ key, body: out, contentType: "video/mp4" });
  return {
    url: stored.url,
    storageKey: stored.storageKey,
    durationSec: metadata.durationSec!,
    width: metadata.width,
    height: metadata.height,
  };
}

export async function brandVideo(input: {
  buffer: Buffer;
  userId: string;
  filename: string;
  brand: BrandKit;
}): Promise<{ url: string; storageKey: string; durationSec: number; width: number; height: number }> {
  const accent = (input.brand.brandColors?.match(/#([0-9a-fA-F]{3,8})/) || ["#0f766e"])[0];
  const out = await withTempFiles(input.buffer, "mp4", async (inPath, outPath) => {
    const filters = [
      `drawbox=x=0:y=ih-60:w=iw:h=60:color=${accent.replace("#", "0x")}:t=fill`,
    ];
    await runFfmpeg((cmd) =>
      cmd
        .input(inPath)
        .videoFilters(filters)
        .outputOptions(["-c:v libx264", "-c:a aac", "-movflags +faststart"])
        .output(outPath)
    );
  });
  const key = makeStorageKey(input.userId, `vbrand-${input.filename}.mp4`);
  const metadata = await inspectMedia(out, false);
  const stored = await putObject({ key, body: out, contentType: "video/mp4" });
  return {
    url: stored.url,
    storageKey: stored.storageKey,
    durationSec: metadata.durationSec!,
    width: metadata.width,
    height: metadata.height,
  };
}

export async function createSnippet(input: {
  buffer: Buffer;
  userId: string;
  filename: string;
  durationSec?: number;
}): Promise<{ url: string; storageKey: string; durationSec: number; width: number; height: number }> {
  const clip = Math.min(30, Math.max(3, input.durationSec ?? 8));
  return trimVideo({
    buffer: input.buffer,
    userId: input.userId,
    filename: `snippet-${input.filename}`,
    startSec: 0,
    endSec: clip,
  });
}
