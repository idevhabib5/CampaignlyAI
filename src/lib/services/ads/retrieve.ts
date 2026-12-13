import { prisma } from "@/lib/db";
import { buildEmbedText, cosineSimilarity, embedText } from "./embeddings";
import type { ExtractedVariables, RetrieveResult } from "./types";

export type RetrieveOptions = {
  userId: string;
  query: string;
  industry?: string | null;
  objective?: string | null;
  location?: string | null;
  language?: string | null;
  topK?: number;
  includeArchived?: boolean;
};

function parseVariables(json: string | null | undefined): ExtractedVariables | null {
  if (!json) return null;
  try {
    return JSON.parse(json) as ExtractedVariables;
  } catch {
    return null;
  }
}

export async function retrieveResearchContext(options: RetrieveOptions): Promise<RetrieveResult[]> {
  const topK = options.topK ?? 5;
  const { vector } = await embedText(options.query);

  const where: {
    userId: string;
    status?: { not: string } | string;
    industry?: string;
    language?: string;
  } = {
    userId: options.userId,
  };

  if (!options.includeArchived) {
    where.status = { not: "archived" };
  }
  if (options.industry) {
    where.industry = options.industry;
  }
  if (options.language) {
    where.language = options.language;
  }

  // Prefer tenant items; also allow system-shared fixtures owned by same user (seeded to demo owner).
  let items = await prisma.adResearchItem.findMany({
    where,
    include: { embedding: true, analysis: true },
    take: 80,
  });

  // If industry filter yields too few, relax industry but keep tenant
  if (items.length < 3 && options.industry) {
    const relaxed = await prisma.adResearchItem.findMany({
      where: {
        userId: options.userId,
        status: { not: "archived" },
        id: { notIn: items.map((i) => i.id) },
      },
      include: { embedding: true, analysis: true },
      take: 40,
    });
    items = [...items, ...relaxed];
  }

  const scored: RetrieveResult[] = [];

  for (const item of items) {
    let sim = 0;
    if (item.embedding?.vectorJson) {
      try {
        const stored = JSON.parse(item.embedding.vectorJson) as number[];
        sim = cosineSimilarity(vector, stored);
      } catch {
        sim = 0;
      }
    } else {
      // Fallback textual overlap
      const hay = `${item.headline || ""} ${item.primaryText || ""}`.toLowerCase();
      const qTokens = options.query.toLowerCase().split(/\W+/).filter((t) => t.length > 3);
      const hits = qTokens.filter((t) => hay.includes(t)).length;
      sim = qTokens.length ? hits / qTokens.length : 0;
    }

    // Rerank boosts
    let boost = 0;
    if (options.industry && item.industry === options.industry) boost += 0.08;
    if (item.verifiedScore && item.evidenceType === "verified_performance") {
      boost += Math.min(0.12, (item.verifiedScore / 100) * 0.12);
    } else if (item.researchScore) {
      boost += Math.min(0.08, (item.researchScore / 100) * 0.08);
    }
    if (options.location && item.country) {
      const loc = options.location.toLowerCase();
      if (loc.includes("australia") || loc.includes("au") || loc.includes("sydney") || loc.includes("melbourne")) {
        if (item.country.toUpperCase() === "AU") boost += 0.04;
      }
    }

    const finalScore = sim + boost;
    const variables = parseVariables(item.analysis?.variablesJson);
    const whyParts = [
      options.industry && item.industry === options.industry ? "same industry" : null,
      item.evidenceType === "verified_performance" ? "verified performance signal" : "research observation",
      variables?.hookCategory ? `hook: ${variables.hookCategory}` : null,
      variables?.marketingAngle ? `angle: ${variables.marketingAngle}` : null,
    ].filter(Boolean);

    scored.push({
      researchItemId: item.id,
      score: finalScore,
      headline: item.headline,
      primaryText: item.primaryText,
      industry: item.industry,
      evidenceType: item.evidenceType,
      researchScore: item.researchScore,
      verifiedScore: item.verifiedScore,
      why: whyParts.join(" · ") || "semantic similarity",
      variables,
    });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK);
}

export async function ingestResearchEmbedding(researchItemId: string, userId: string) {
  const item = await prisma.adResearchItem.findFirst({
    where: { id: researchItemId, userId },
    include: { analysis: true },
  });
  if (!item) throw new Error("Research item not found");

  const vars = parseVariables(item.analysis?.variablesJson);
  const embedTextValue = buildEmbedText({
    headline: item.headline,
    primaryText: item.primaryText,
    industry: item.industry,
    offer: vars?.offer || null,
    angle: vars?.marketingAngle || null,
    hook: vars?.hook || null,
    audience: vars?.targetAudience || null,
  });

  const { vector, dimensions } = await embedText(embedTextValue);

  return prisma.adEmbedding.upsert({
    where: { researchItemId: item.id },
    create: {
      researchItemId: item.id,
      embedText: embedTextValue,
      vectorJson: JSON.stringify(vector),
      dimensions,
      industry: item.industry,
      objective: vars?.funnelStage || null,
      hookCategory: vars?.hookCategory || null,
      creativeFormat: item.creativeFormat || vars?.creativeFormat || null,
      funnelStage: vars?.funnelStage || null,
      language: item.language,
      evidenceType: item.evidenceType,
    },
    update: {
      embedText: embedTextValue,
      vectorJson: JSON.stringify(vector),
      dimensions,
      industry: item.industry,
      objective: vars?.funnelStage || null,
      hookCategory: vars?.hookCategory || null,
      creativeFormat: item.creativeFormat || vars?.creativeFormat || null,
      funnelStage: vars?.funnelStage || null,
      language: item.language,
      evidenceType: item.evidenceType,
    },
  });
}
