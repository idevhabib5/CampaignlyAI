import { access } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { homedir } from "node:os";
import { execFileSync } from "node:child_process";
import ffmpeg from "fluent-ffmpeg";
let resolved: { ffmpegPath?: string; ffprobePath?: string } | undefined;

function candidateBins() {
  const home = homedir();
  const local = process.env.LOCALAPPDATA || path.join(home, "AppData", "Local");
  return [
    process.env.FFMPEG_PATH,
    process.env.FFPROBE_PATH,
    "ffmpeg",
    "ffprobe",
    path.join(local, "Microsoft", "WinGet", "Links", "ffmpeg.exe"),
    path.join(local, "Microsoft", "WinGet", "Links", "ffprobe.exe"),
    "C:\\ffmpeg\\bin\\ffmpeg.exe",
    "C:\\ffmpeg\\bin\\ffprobe.exe",
  ].filter(Boolean) as string[];
}

function whichOnPath(bin: string): string | null {
  try {
    const cmd = process.platform === "win32" ? "where" : "which";
    const out = execFileSync(cmd, [bin], { encoding: "utf8" }).trim().split(/\r?\n/)[0];
    return out || null;
  } catch {
    return null;
  }
}

async function fileExists(p: string) {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

/** Point fluent-ffmpeg at WinGet / PATH binaries even if the Node process started before install. */
export async function ensureFfmpegPaths(): Promise<{ ffmpegPath?: string; ffprobePath?: string }> {
  if (resolved) {
    return resolved;
  }
  let ffmpegPath =
    process.env.FFMPEG_PATH ||
    whichOnPath("ffmpeg") ||
    whichOnPath("ffmpeg.exe") ||
    null;
  let ffprobePath =
    process.env.FFPROBE_PATH ||
    whichOnPath("ffprobe") ||
    whichOnPath("ffprobe.exe") ||
    null;

  for (const c of candidateBins()) {
    if (!ffmpegPath && /ffmpeg(\.exe)?$/i.test(c) && (c === "ffmpeg" ? whichOnPath("ffmpeg") : existsSync(c))) {
      ffmpegPath = c === "ffmpeg" ? whichOnPath("ffmpeg") : c;
    }
    if (!ffprobePath && /ffprobe(\.exe)?$/i.test(c) && (c === "ffprobe" ? whichOnPath("ffprobe") : existsSync(c))) {
      ffprobePath = c === "ffprobe" ? whichOnPath("ffprobe") : c;
    }
  }

  // WinGet Links folder (common after winget install Gyan.FFmpeg)
  const wingetFfmpeg = path.join(
    process.env.LOCALAPPDATA || path.join(homedir(), "AppData", "Local"),
    "Microsoft",
    "WinGet",
    "Links",
    "ffmpeg.exe"
  );
  const wingetFfprobe = path.join(
    process.env.LOCALAPPDATA || path.join(homedir(), "AppData", "Local"),
    "Microsoft",
    "WinGet",
    "Links",
    "ffprobe.exe"
  );
  if (!ffmpegPath && (await fileExists(wingetFfmpeg))) ffmpegPath = wingetFfmpeg;
  if (!ffprobePath && (await fileExists(wingetFfprobe))) ffprobePath = wingetFfprobe;

  if (ffmpegPath) ffmpeg.setFfmpegPath(ffmpegPath);
  if (ffprobePath) ffmpeg.setFfprobePath(ffprobePath);
  if (ffmpegPath && ffprobePath) resolved = { ffmpegPath, ffprobePath };
  return { ffmpegPath: ffmpegPath || undefined, ffprobePath: ffprobePath || undefined };
}

export async function isFfmpegAvailable(): Promise<boolean> {
  await ensureFfmpegPaths();
  return new Promise((resolve) => {
    ffmpeg.getAvailableFormats((err) => {
      resolve(!err);
    });
  });
}

