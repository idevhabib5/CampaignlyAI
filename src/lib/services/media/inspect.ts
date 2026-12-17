import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { ensureFfmpegPaths } from "./ffmpeg-runtime";

const execute = promisify(execFile);
export const MAX_MEDIA_BYTES = 25 * 1024 * 1024;
export const hashMedia = (buffer: Buffer) => createHash("sha256").update(buffer).digest("hex");

export function detectMedia(buffer: Buffer) {
  if (buffer.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) return { mimeType: "image/jpeg", mediaType: "image" as const, ext: "jpg" };
  if (buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return { mimeType: "image/png", mediaType: "image" as const, ext: "png" };
  if (buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") return { mimeType: "image/webp", mediaType: "image" as const, ext: "webp" };
  if (buffer.toString("ascii", 4, 8) === "ftyp" && /^(isom|iso[2-9]|mp4[12]|avc1|M4V |MSNV)/.test(buffer.toString("ascii", 8, 12))) return { mimeType: "video/mp4", mediaType: "video" as const, ext: "mp4" };
  if (buffer.subarray(0, 4).equals(Buffer.from([26, 69, 223, 163])) && buffer.subarray(0, 4096).includes(Buffer.from("webm"))) return { mimeType: "video/webm", mediaType: "video" as const, ext: "webm" };
  throw Error("Unsupported file contents. Use JPEG, PNG, WebP, MP4 or WebM.");
}

type Probe = { streams?: Array<{ codec_type?: string; codec_name?: string; width?: number; height?: number; duration?: string; tags?: { rotate?: string }; side_data_list?: Array<{ rotation?: number }> }>; format?: { duration?: string } };
export function videoMetadata(probe: Probe) {
  const stream = probe.streams?.find(s => s.codec_type === "video");
  const seconds = Number(probe.format?.duration || stream?.duration);
  const rotation = Math.round(Number(stream?.side_data_list?.find(s => s.rotation !== undefined)?.rotation ?? stream?.tags?.rotate ?? 0));
  let width = Number(stream?.width), height = Number(stream?.height);
  if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 600 || !width || !height || width > 8192 || height > 8192 || !Number.isFinite(rotation))
    throw Error("Invalid video metadata. Videos must be at most 10 minutes and 8192 pixels per side.");
  if (Math.abs(rotation) % 180 === 90) [width, height] = [height, width];
  return { width, height, durationMs: Math.round(seconds * 1000), durationSec: Math.ceil(seconds), rotation,
    hasAudio: Boolean(probe.streams?.some(s => s.codec_type === "audio")), codec: stream?.codec_name };
}

export async function inspectMedia(buffer: Buffer, makeThumbnail = true) {
  if (!buffer.length || buffer.length > MAX_MEDIA_BYTES) throw Error("Media must contain data and be at most 25MB.");
  const detected = detectMedia(buffer);
  const common = { ...detected, contentHash: hashMedia(buffer), sizeBytes: buffer.length, inspectedAt: new Date() };
  if (detected.mediaType === "image") {
    const image = sharp(buffer, { limitInputPixels: 40000000, failOn: "warning" });
    const metadata = await image.metadata();
    if (!metadata.width || !metadata.height || (metadata.pages || 1) > 1) throw Error("Use a valid, non-animated image.");
    // Decode fully to reject truncated or corrupt files; apply EXIF orientation.
    const { data, info } = await image.rotate().raw().toBuffer({ resolveWithObject: true });
    const thumbnail = makeThumbnail ? await sharp(data, { raw: info }).resize(480, 480, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer() : undefined;
    return { ...common, width: info.width, height: info.height, durationSec: undefined, durationMs: undefined,
      hasAudio: false, rotation: 0, thumbnail, analysisJson: JSON.stringify({ format: metadata.format, orientation: metadata.orientation || 1 }) };
  }
  const bins = await ensureFfmpegPaths();
  if (!bins.ffprobePath || (makeThumbnail && !bins.ffmpegPath)) throw Error("Video inspection requires FFprobe and FFmpeg on this host.");
  const dir = await mkdtemp(path.join(tmpdir(), "campaignly-inspect-"));
  try {
    const input = path.join(dir, "input." + detected.ext);
    await writeFile(input, buffer);
    const result = await execute(bins.ffprobePath, ["-v", "error", "-protocol_whitelist", "file,pipe", "-show_streams", "-show_format", "-of", "json", input], { timeout: 20000, maxBuffer: 1024 * 1024, windowsHide: true });
    const metadata = videoMetadata(JSON.parse(result.stdout));
    let thumbnail: Buffer | undefined;
    if (makeThumbnail) {
      const output = path.join(dir, "thumbnail.jpg");
      await execute(bins.ffmpegPath!, ["-v", "error", "-nostdin", "-protocol_whitelist", "file,pipe", "-ss", String(Math.min(1, metadata.durationMs / 2000)), "-i", input, "-frames:v", "1", "-vf", "scale=480:480:force_original_aspect_ratio=decrease", "-threads", "1", "-y", output], { timeout: 20000, maxBuffer: 1024 * 1024, windowsHide: true });
      thumbnail = await readFile(output);
    }
    const { codec, ...measured } = metadata;
    return { ...common, ...measured, thumbnail, analysisJson: JSON.stringify({ ...measured, codec }) };
  } catch (error) {
    if (error instanceof Error && /metadata/.test(error.message)) throw error;
    throw Error("Video inspection failed. Check that the file is playable and FFmpeg/FFprobe are installed.");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
