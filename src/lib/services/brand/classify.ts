import sharp from "sharp";
import { createHash } from "node:crypto";
import { colorRoles, swatch, type Identity, type Logo } from "./identity";
import type { sampleDocument } from "./sample";
type Sample = ReturnType<typeof sampleDocument>;
export function classify(samples: Sample["samples"]) {
  const colors: Identity["colors"] = {};
  for (const role of colorRoles) {
    const scores = new Map<string, { weight: number; sources: Set<string> }>();
    for (const sample of samples.filter(
      (s) => s.role === role && /^#[A-F0-9]{6}$/i.test(s.value),
    )) {
      const score = scores.get(sample.value) || {
        weight: 0,
        sources: new Set<string>(),
      };
      score.weight += sample.weight;
      score.sources.add(sample.source);
      scores.set(sample.value, score);
    }
    const best = [...scores].sort((a, b) => b[1].weight - a[1].weight);
    const winner =
      best.find(
        ([hex, v]) =>
          !["accent", "secondary"].includes(role) ||
          hex !== colors.primary?.hex ||
          [...v.sources].some((s) => s.startsWith("CSS variable")),
      ) || best[0];
    if (!winner) continue;
    const [hex, v] = winner;
    const declared = [...v.sources].some((s) => s.startsWith("CSS variable"));
    colors[role] = swatch(
      hex,
      declared ? "Declared CSS token" : "Inferred",
      ([...v.sources].join(", ") + " · score " + v.weight).slice(0, 300),
      declared ? 0.95 : Math.min(0.89, 0.4 + v.weight / 60),
    );
  }
  return colors;
}
export async function prepareLogo(
  bytes: Buffer,
  item: Sample["logos"][number],
) {
  if (!bytes.length || bytes.length > 8388608) return;
  const image = sharp(bytes, { limitInputPixels: 16000000, failOn: "error" });
  const { format, width, height, hasAlpha, pages } = await image.metadata();
  if (
    !format ||
    !["png", "jpeg", "webp", "svg"].includes(format) ||
    !width ||
    !height ||
    width < 16 ||
    height < 10 ||
    width / height > 14 ||
    height / width > 3 ||
    (pages || 1) > 1
  )
    return;
  if (
    format === "svg" &&
    /<!ENTITY|<!DOCTYPE|<script|<foreignObject|(?:href|src)\s*=\s*["'](?!#)|@import|url\(\s*["']?(?!#)/i.test(
      bytes.toString(),
    )
  )
    return;
  const png = await image
    .resize(720, 360, { fit: "inside", withoutEnlargement: format !== "svg" })
    .png()
    .toBuffer();
  const pixels = await sharp(png)
    .resize(48, 32, { fit: "fill" })
    .ensureAlpha()
    .raw()
    .toBuffer();
  const bins = new Map<string, number>();
  let opaque = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 160) continue;
    opaque++;
    const key = pixels.subarray(i, i + 3).toString("hex");
    bins.set(key, (bins.get(key) || 0) + 1);
  }
  if (opaque < 12 || (bins.size === 1 && opaque === 1536)) return;
  const photo = bins.size > opaque * 0.55;
  if (photo && !hasAlpha && item.score < 65) return;
  if (
    item.label === "Social preview" &&
    (photo || (!hasAlpha && !/logo/i.test(item.url)))
  )
    return;
  const score =
    item.score +
    (opaque < 1450 ? 5 : 0) +
    (width >= 100 ? 4 : 0) +
    (width > height ? 3 : 0) -
    (photo ? 12 : 0) -
    (width < 48 ? 10 : 0);
  const dominant = [...bins]
    .sort((a, b) => b[1] - a[1])
    .find(([hex]) => {
      const rgb = [...Buffer.from(hex, "hex")];
      return Math.max(...rgb) - Math.min(...rgb) > 25;
    });
  const logo: Logo = {
    source:
      item.label +
      " · " +
      (item.inline ? "SVG" : format.toUpperCase()) +
      " · " +
      new URL(item.url).hostname,
    confidence: Math.min(0.98, Math.max(0.05, score / 100)),
    width,
    height,
    preview: "data:image/png;base64," + png.toString("base64"),
  };
  const signature = await sharp(png)
    .resize(12, 8, { fit: "fill" })
    .ensureAlpha()
    .raw()
    .toBuffer();
  return {
    logo,
    signature,
    hash: createHash("sha256").update(pixels).digest("hex"),
    color:
      !photo && dominant && dominant[1] > opaque * 0.03
        ? "#" + dominant[0].toUpperCase()
        : undefined,
  };
}
