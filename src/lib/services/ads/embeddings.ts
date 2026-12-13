/**
 * Gemini embeddings with deterministic local fallback for offline/demo.
 * Stored in SQLite as JSON vectors; cosine retrieve in-process.
 */

const EMBED_DIM = 64;

function getGeminiKey() {
  return process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_AI_API_KEY?.trim() || "";
}

function isMockAiEnabled() {
  return process.env.USE_MOCK_AI !== "false";
}

/** Deterministic pseudo-embedding from text (stable across runs). */
export function localEmbed(text: string, dimensions = EMBED_DIM): number[] {
  const vec = new Array(dimensions).fill(0);
  const normalized = text.toLowerCase().replace(/\s+/g, " ").trim();
  if (!normalized) return vec;

  for (let i = 0; i < normalized.length; i++) {
    const code = normalized.charCodeAt(i);
    const idx = (code * (i + 1) * 17) % dimensions;
    vec[idx] += ((code % 13) - 6) / 6;
    const idx2 = (code * 31 + i * 7) % dimensions;
    vec[idx2] += Math.sin(code + i) * 0.15;
  }

  // Boost token hashes for better semantic-ish clustering
  for (const token of normalized.split(/[^a-z0-9]+/).filter(Boolean)) {
    let h = 0;
    for (let i = 0; i < token.length; i++) h = (h * 31 + token.charCodeAt(i)) >>> 0;
    const idx = h % dimensions;
    vec[idx] += 1.2;
    vec[(h * 7) % dimensions] += 0.6;
  }

  return l2Normalize(vec);
}

export function l2Normalize(vec: number[]): number[] {
  const mag = Math.sqrt(vec.reduce((s, v) => s + v * v, 0)) || 1;
  return vec.map((v) => v / mag);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  let dot = 0;
  for (let i = 0; i < n; i++) dot += a[i] * b[i];
  return dot;
}

async function geminiEmbed(text: string): Promise<number[] | null> {
  const key = getGeminiKey();
  if (!key) return null;

  const model = process.env.GEMINI_EMBED_MODEL?.trim() || "text-embedding-004";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:embedContent?key=${encodeURIComponent(key)}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: `models/${model}`,
      content: { parts: [{ text: text.slice(0, 8000) }] },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Gemini embed failed (${res.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await res.json()) as {
    embedding?: { values?: number[] };
  };
  const values = data.embedding?.values;
  if (!Array.isArray(values) || values.length === 0) {
    throw new Error("Gemini embed returned empty vector");
  }
  return l2Normalize(values);
}

export async function embedText(text: string): Promise<{
  vector: number[];
  dimensions: number;
  source: "gemini" | "local";
}> {
  const cleaned = text.trim();
  if (!cleaned) {
    const vector = localEmbed(" ");
    return { vector, dimensions: vector.length, source: "local" };
  }

  if (!isMockAiEnabled() && getGeminiKey()) {
    try {
      const vector = await geminiEmbed(cleaned);
      if (vector) {
        return { vector, dimensions: vector.length, source: "gemini" };
      }
    } catch {
      // fall through to local
    }
  }

  const vector = localEmbed(cleaned);
  return { vector, dimensions: vector.length, source: "local" };
}

export function buildEmbedText(parts: {
  headline?: string | null;
  primaryText?: string | null;
  industry?: string | null;
  offer?: string | null;
  angle?: string | null;
  hook?: string | null;
  audience?: string | null;
}): string {
  return [
    parts.industry && `Industry: ${parts.industry}`,
    parts.headline && `Headline: ${parts.headline}`,
    parts.primaryText && `Body: ${parts.primaryText}`,
    parts.hook && `Hook: ${parts.hook}`,
    parts.angle && `Angle: ${parts.angle}`,
    parts.offer && `Offer: ${parts.offer}`,
    parts.audience && `Audience: ${parts.audience}`,
  ]
    .filter(Boolean)
    .join("\n");
}
