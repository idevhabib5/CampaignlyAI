export type Cue = { startMs: number; endMs: number; text: string };
export function parseCaptionTrack(vtt: string, durationMs: number): Cue[] {
  if (vtt.length > 100000 || !vtt.replace(/^\uFEFF/, "").startsWith("WEBVTT")) throw Error("Captions must be a valid WebVTT transcript.");
  const cues: Cue[] = [];
  const time = (value: string) => {
    if (!/^\d{2}:\d{2}:\d{2}\.\d{3}$/.test(value)) throw Error("Invalid caption timestamp.");
    const [hours, minutes, seconds] = value.split(":").map(Number);
    if (minutes >= 60 || seconds >= 60) throw Error("Invalid caption timestamp.");
    return Math.round((hours * 3600 + minutes * 60 + seconds) * 1000);
  };
  for (const block of vtt.replace(/\r/g, "").split(/\n\s*\n/).slice(1)) {
    if (!block.trim()) continue;
    const lines = block.trim().split("\n");
    const index = lines.findIndex(line => line.includes(" --> "));
    if (index < 0 || index > 1) throw Error("Invalid caption cue.");
    const parts = lines[index].split(" --> ");
    const startMs = time(parts[0]), endMs = time(parts[1]);
    const text = lines.slice(index + 1).join(" ").trim();
    if (!text || text.length > 200 || /[<>]/.test(text) || startMs >= endMs || endMs > durationMs || (cues.length && startMs < cues[cues.length - 1].endMs)) throw Error("Caption text/timing needs review before rendering.");
    cues.push({ startMs, endMs, text });
    if (cues.length > 100) throw Error("Too many caption cues.");
  }
  if (!cues.length) throw Error("Caption transcript is empty.");
  return cues;
}
export function clipCues(cues: Cue[], startMs: number, durationMs: number) {
  const clipped = cues.filter(cue => cue.endMs > startMs && cue.startMs < startMs + durationMs).map(cue => ({
    ...cue, startMs: Math.max(0, cue.startMs - startMs), endMs: Math.min(durationMs, cue.endMs - startMs),
  }));
  if (clipped.length > 12) throw Error("Too many captions in one scene. Simplify the transcript.");
  return clipped;
}
