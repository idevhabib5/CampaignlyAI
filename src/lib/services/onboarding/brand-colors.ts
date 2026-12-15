/**
 * Extract primary/secondary brand colors from an image buffer (Sharp).
 * Used during M01 logo upload.
 */

export type BrandColorPair = {
  primary: string;
  secondary: string;
};

function clampByte(n: number) {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function toHex(r: number, g: number, b: number) {
  return (
    "#" +
    [r, g, b]
      .map((v) => clampByte(v).toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

function luminance(r: number, g: number, b: number) {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

function saturation(r: number, g: number, b: number) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === 0) return 0;
  return (max - min) / max;
}

function colorDistance(
  a: [number, number, number],
  b: [number, number, number]
) {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/**
 * Quantize image to a small palette and pick two brand-friendly colors.
 * Skips near-white / near-black backgrounds when possible.
 */
export async function extractBrandColors(buffer: Buffer): Promise<BrandColorPair> {
  const sharp = (await import("sharp")).default;
  const { data, info } = await sharp(buffer,{limitInputPixels: 25000000})
    .resize(64, 64, { fit: "inside" })
    .toColourspace("srgb").ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const buckets = new Map<string, { count: number; r: number; g: number; b: number }>();
  const channels = info.channels || 3;

  for (let i = 0; i < data.length; i += channels) {
    if(channels===4 && data[i+3]<128)continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    // 4-bit quantization
    const qr = r >> 4;
    const qg = g >> 4;
    const qb = b >> 4;
    const key = `${qr},${qg},${qb}`;
    const prev = buckets.get(key);
    if (prev) {
      prev.count += 1;
      prev.r += r;
      prev.g += g;
      prev.b += b;
    } else {
      buckets.set(key, { count: 1, r, g, b });
    }
  }

  const all = [...buckets.values()];
  const ink = all.filter(({r,g,b})=>Math.min(r,g,b)<235);
  const scored = (ink.length ? ink : all)
    .map((bucket) => {
      const r = bucket.r / bucket.count;
      const g = bucket.g / bucket.count;
      const b = bucket.b / bucket.count;
      const lum = luminance(r, g, b);
      const sat = saturation(r, g, b);
      // Prefer saturated mid-tones; downweight white/black backgrounds
      const bgPenalty = lum > 0.92 || lum < 0.08 ? 0.15 : 1;
      const score = bucket.count * (0.35 + sat) * bgPenalty;
      return { r, g, b, score, count: bucket.count, sat, lum };
    })
    .sort((a, b) => b.score - a.score);


  if (scored.length === 0) throw Error("No visible logo pixels");

  const primary = scored[0];
  let secondary = scored.find(
    (c) => colorDistance([c.r, c.g, c.b], [primary.r, primary.g, primary.b]) > 55
  );
  if (!secondary) {
    secondary = scored[1] || {
      r: Math.min(255, primary.r + 40),
      g: Math.min(255, primary.g + 20),
      b: Math.max(0, primary.b - 30),
      score: 0,
      count: 0,
      sat: 0,
      lum: 0,
    };
  }

  return {
    primary: toHex(primary.r, primary.g, primary.b),
    secondary: toHex(secondary.r, secondary.g, secondary.b),
  };
}

/** Normalize #RGB / #RRGGBB to uppercase #RRGGBB; fallback if invalid. */
export function normalizeHexColor(input: string | undefined | null, fallback: string) {
  if (!input) return fallback;
  const raw = input.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(raw)) {
    const r = raw[1];
    const g = raw[2];
    const b = raw[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}
