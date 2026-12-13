import { prisma } from "@/lib/db";
import { extractAdVariables } from "../extract";
import { ingestResearchEmbedding } from "../retrieve";
import { computeCreativeResearchScore } from "../score";

export async function createManualResearchItem(input: {
  userId: string;
  name?: string;
  industry?: string;
  advertiser?: string;
  headline: string;
  primaryText: string;
  description?: string;
  cta?: string;
  creativeFormat?: string;
  country?: string;
  language?: string;
  notes?: string;
  platforms?: string[];
}) {
  const extracted = await extractAdVariables({
    headline: input.headline,
    primaryText: input.primaryText,
    description: input.description,
    cta: input.cta,
    industry: input.industry,
    creativeFormat: input.creativeFormat,
  });

  const research = computeCreativeResearchScore({
    headline: input.headline,
    primaryText: input.primaryText,
    cta: input.cta,
    creativeFormat: input.creativeFormat,
    variables: extracted.variables,
  });

  const item = await prisma.adResearchItem.create({
    data: {
      userId: input.userId,
      sourceType: "MANUAL",
      externalId: `manual_${Date.now()}`,
      name: input.name || input.headline.slice(0, 80),
      industry: input.industry || extracted.variables.industry || null,
      advertiser: input.advertiser || "Manual",
      headline: input.headline,
      primaryText: input.primaryText,
      description: input.description || null,
      cta: input.cta || extracted.variables.cta || "Learn More",
      country: input.country || null,
      platformsJson: JSON.stringify(input.platforms || []),
      creativeFormat: input.creativeFormat || extracted.variables.creativeFormat || null,
      language: input.language || "en",
      notes: input.notes || null,
      status: "active",
      researchScore: research.score,
      verifiedScore: null,
      evidenceType: "public_observation",
      analysis: {
        create: {
          variablesJson: JSON.stringify(extracted.variables),
          model: extracted.model,
          source: extracted.source,
        },
      },
    },
    include: { analysis: true, performance: true, embedding: true },
  });

  await ingestResearchEmbedding(item.id, input.userId);

  return prisma.adResearchItem.findFirstOrThrow({
    where: { id: item.id },
    include: { analysis: true, performance: true, embedding: true },
  });
}
