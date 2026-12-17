import { spawn } from "node:child_process";
import { mkdtemp, writeFile, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp, { type OverlayOptions } from "sharp";
import type { PlannerContext, Storyboard } from "../storyboard/schema";
import { validateStoryboard } from "../storyboard/validate";
import { ensureFfmpegPaths } from "../media/ffmpeg-runtime";
import { inspectMedia, hashMedia, MAX_MEDIA_BYTES } from "../media/inspect";
import { readStoredObject, captionStorageKey } from "../media/storage";
import { clipCues, parseCaptionTrack, type Cue } from "./captions";
import { outputSize, type RenderOptions, type RenderAsset } from "./types";

const xml = (value: string) => value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/[<>&"']/g, char => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[char]!);
const fonts = { system: "DejaVu Sans,Arial,sans-serif", display: "DejaVu Sans,Arial,sans-serif", serif: "DejaVu Serif,Georgia,serif", rounded: "DejaVu Sans,Arial,sans-serif", mono: "DejaVu Sans Mono,monospace" };
function textLines(text: string, limit: number) {
  const words = text.replace(/\s+/g, " ").trim().split(" ").flatMap(word => word.match(new RegExp(`.{1,${limit}}`, "gu")) || []);
  const lines: string[] = [];
  for (const word of words) {
    if (!lines.length || lines[lines.length - 1].length + word.length + 1 > limit) lines.push(word);
    else lines[lines.length - 1] += " " + word;
  }
  return lines;
}
export async function textLayer(text: string, position: "top" | "center" | "bottom", size: { width: number; height: number }, brand: PlannerContext["brand"], caption = false) {
  const fontSize = Math.round(Math.min(size.width, size.height) * (caption ? 0.034 : 0.045));
  const lines = textLines(text, Math.floor(size.width * 0.86 / (fontSize * 0.62)));
  const lineHeight = fontSize * 1.3, boxHeight = lines.length * lineHeight + fontSize;
  const y = position === "top" ? size.height * 0.08 : position === "center" ? (size.height - boxHeight) / 2 : size.height * (caption ? 0.96 : 0.86) - boxHeight;
  const accent = /^#[a-f0-9]{6}$/i.test(brand.secondary) ? brand.secondary : "#ea580c";
  const svg = `<svg width="${size.width}" height="${size.height}" xmlns="http://www.w3.org/2000/svg"><rect x="${size.width * 0.05}" y="${y}" width="${size.width * 0.9}" height="${boxHeight}" rx="12" fill="#000" fill-opacity="0.76"/><rect x="${size.width * 0.05}" y="${y}" width="6" height="${boxHeight}" fill="${accent}"/><text font-family="${fonts[brand.font] || fonts.system}" font-size="${fontSize}" font-weight="600" fill="white" text-anchor="middle">${lines.map((line, i) => `<tspan x="${size.width / 2}" y="${y + fontSize + i * lineHeight}">${xml(line)}</tspan>`).join("")}</text></svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

export function runEncoder(binary: string, args: string[], cwd: string, signal: AbortSignal) {
  signal.throwIfAborted();
  return new Promise<void>((resolve, reject) => {
    // No shell. All filter expressions/paths are compiler-owned; user text is PNG.
    const child = spawn(binary, ["-hide_banner", "-v", "error", "-nostdin", "-y", ...args], { cwd, windowsHide: true, stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "", timedOut = false;
    child.stderr.on("data", chunk => { stderr = (stderr + chunk).slice(-2000); });
    const abort = () => child.kill("SIGKILL");
    signal.addEventListener("abort", abort, { once: true });
    const timer = setTimeout(() => { timedOut = true; abort(); }, 120000);
    const clean = () => { clearTimeout(timer); signal.removeEventListener("abort", abort); };
    child.on("error", error => { clean(); reject(error); });
    child.on("close", code => {
      clean();
      if (signal.aborted) reject(Error("Render cancelled or worker lease lost."));
      else if (timedOut) reject(Error("Video encoding exceeded its time limit."));
      else if (code !== 0) reject(Error("Video encoding failed: " + stderr.replace(/[\r\n]+/g, " ").slice(-500)));
      else resolve();
    });
    if (signal.aborted) abort();
  });
}

export async function renderVideo(input: {
  userId: string; plan: Storyboard; context: PlannerContext; assets: RenderAsset[]; options: RenderOptions;
  signal: AbortSignal; progress: (stage: string, progress: number) => Promise<void>;
}) {
  const plan = validateStoryboard(input.plan, input.context);
  const bins = await ensureFfmpegPaths();
  if (!bins.ffmpegPath || !bins.ffprobePath) throw Error("Install FFmpeg and FFprobe on the media worker.");
  const size = outputSize(plan.aspectRatio, input.options.resolution);
  const dir = await mkdtemp(path.join(tmpdir(), "campaignly-render-"));
  const paths = new Map<string, string>(), transcripts = new Map<string, Cue[]>();
  try {
    await input.progress("Inspecting source files", 5);
    for (const [index, asset] of input.assets.entries()) {
      const bytes = await readStoredObject(asset.storageKey, MAX_MEDIA_BYTES, input.signal);
      if (asset.contentHash && hashMedia(bytes) !== asset.contentHash) throw Error("Source file changed. Inspect it and generate a new storyboard.");
      const measured = await inspectMedia(bytes, false);
      if (measured.mediaType !== asset.mediaType || measured.width !== asset.width || measured.height !== asset.height || (asset.mediaType === "video" && (Math.abs(measured.durationMs! - asset.durationMs!) > 100 || measured.hasAudio !== asset.hasAudio))) throw Error("Source metadata changed. Inspect it and generate a new storyboard.");
      const filename = `source-${index}.${asset.mediaType === "image" ? "png" : measured.ext}`;
      await writeFile(path.join(dir, filename), asset.mediaType === "image" ? await sharp(bytes).rotate().png().toBuffer() : bytes);
      paths.set(asset.id, filename);
      if (input.options.includeCaptions && asset.mediaType === "video" && asset.captionTrackUrl) {
        const track = await readStoredObject(captionStorageKey(asset.captionTrackUrl, input.userId), 100000, input.signal);
        transcripts.set(asset.id, parseCaptionTrack(track.toString("utf8"), asset.durationMs!));
      }
    }
    if (input.options.includeCaptions && !transcripts.size) throw Error("No saved, valid caption transcript is available for the selected video clips.");
    const parts: string[] = [];
    const encode = async (args: string[]) => runEncoder(bins.ffmpegPath!, args, dir, input.signal);
    const outputArgs = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-maxrate", "4M", "-bufsize", "8M", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-ar", "48000", "-ac", "2", "-threads", "2", "-map_metadata", "-1"];
    for (const [index, scene] of plan.scenes.entries()) {
      input.signal.throwIfAborted();
      await input.progress(`Rendering scene ${index + 1} of ${plan.scenes.length}`, 15 + Math.floor(index / plan.scenes.length * 60));
      const asset = input.assets.find(asset => asset.id === scene.assetId)!;
      const duration = scene.durationMs / 1000;
      const args = ["-filter_complex_threads", "1"];
      if (asset.mediaType === "image") args.push("-loop", "1", "-framerate", "30");
      else args.push("-ss", String(scene.clip!.startMs / 1000));
      args.push("-protocol_whitelist", "file,pipe", "-i", paths.get(asset.id)!, "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo");
      const anchor = scene.framing.anchor;
      const x = anchor === "left" ? "0" : anchor === "right" ? "iw-ow" : "(iw-ow)/2";
      const y = anchor === "top" ? "0" : anchor === "bottom" ? "ih-oh" : "(ih-oh)/2";
      const scale = scene.framing.fit === "cover"
        ? `scale=${size.width}:${size.height}:force_original_aspect_ratio=increase,crop=${size.width}:${size.height}:${x}:${y}`
        : `scale=${size.width}:${size.height}:force_original_aspect_ratio=decrease,pad=${size.width}:${size.height}:${anchor === "left" ? 0 : anchor === "right" ? "ow-iw" : "(ow-iw)/2"}:${anchor === "top" ? 0 : anchor === "bottom" ? "oh-ih" : "(oh-ih)/2"}:black`;
      let base = `[0:v]${scale},setsar=1,fps=30,trim=duration=${duration},setpts=PTS-STARTPTS`;
      if (scene.motion === "slow_zoom") base += `,zoompan=z='min(1+on*0.0003,1.08)':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=${size.width}x${size.height}:fps=30`;
      if (scene.transition === "fade") base += ",fade=t=in:st=0:d=0.3";
      const filters = [base + "[v0]"];
      const cues = scene.clip ? clipCues(transcripts.get(asset.id) || [], scene.clip.startMs, scene.durationMs) : [];
      const overlays = [...scene.overlays.map(overlay => ({ ...overlay, caption: false })), ...cues.map(cue => ({ ...cue, position: "bottom" as const, caption: true }))];
      for (const [layer, overlay] of overlays.entries()) {
        const file = `scene-${index}-text-${layer}.png`;
        await writeFile(path.join(dir, file), await textLayer(overlay.text, overlay.position, size, input.context.brand, overlay.caption));
        args.push("-loop", "1", "-framerate", "30", "-i", file);
        filters.push(`[v${layer}][${layer + 2}:v]overlay=0:0:enable='gte(t,${overlay.startMs / 1000})*lt(t,${overlay.endMs / 1000})'[v${layer + 1}]`);
      }
      const audio = scene.audio.mode === "original" ? "0:a" : "1:a";
      filters.push(`[${audio}]aresample=48000,aformat=channel_layouts=stereo,apad,atrim=duration=${duration},asetpts=PTS-STARTPTS,volume=${scene.audio.volume},afade=t=in:st=0:d=0.05,afade=t=out:st=${Math.max(0, duration - 0.1)}:d=0.1[a]`);
      const part = `part-${index}.mp4`; parts.push(part);
      args.push("-filter_complex", filters.join(";"), "-map", `[v${overlays.length}]`, "-map", "[a]", "-t", String(duration), ...outputArgs, part);
      await encode(args);
    }
    await input.progress("Rendering brand end card", 80);
    const primary = /^#[a-f0-9]{6}$/i.test(input.context.brand.primary) ? input.context.brand.primary : "#0f766e";
    const endLayers: OverlayOptions[] = [
      { input: await textLayer(plan.endCard.businessName, "center", size, input.context.brand) },
      { input: await textLayer(plan.endCard.cta, "bottom", size, input.context.brand) },
    ];
    if (plan.endCard.logoAssetId) {
      const logo = await sharp(path.join(dir, paths.get(plan.endCard.logoAssetId)!)).resize(Math.round(size.width * 0.3), Math.round(size.height * 0.22), { fit: "inside" }).png().toBuffer({ resolveWithObject: true });
      endLayers.push({ input: logo.data, top: Math.round(size.height * 0.12), left: Math.round((size.width - logo.info.width) / 2) });
    }
    await sharp({ create: { ...size, channels: 4, background: primary } }).composite(endLayers).png().toFile(path.join(dir, "end-card.png"));
    await encode(["-loop", "1", "-framerate", "30", "-i", "end-card.png", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo", "-map", "0:v", "-map", "1:a", "-t", "3", ...outputArgs, "end-card.mp4"]);
    parts.push("end-card.mp4");
    await writeFile(path.join(dir, "concat.txt"), parts.map(file => `file '${file}'`).join("\n"));
    await input.progress("Assembling final video", 87);
    await encode(["-f", "concat", "-safe", "1", "-i", "concat.txt", "-c", "copy", "-movflags", "+faststart", "-t", String(plan.durationMs / 1000), "output.mp4"]);
    if ((await stat(path.join(dir, "output.mp4"))).size > MAX_MEDIA_BYTES) throw Error("Rendered video exceeds the 25MB export limit.");
    const buffer = await readFile(path.join(dir, "output.mp4"));
    await input.progress("Checking video output", 93);
    const metadata = await inspectMedia(buffer);
    if (metadata.width !== size.width || metadata.height !== size.height || Math.abs(metadata.durationMs! - plan.durationMs) > 150 || !metadata.hasAudio) throw Error("Rendered video did not match the storyboard output requirements.");
    input.signal.throwIfAborted();
    return { buffer, metadata };
  } finally { await rm(dir, { recursive: true, force: true, maxRetries: 3 }); }
}
