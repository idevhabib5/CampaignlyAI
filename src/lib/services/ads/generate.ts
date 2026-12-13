import { prisma } from "@/lib/db";
import { generateAdContent } from "@/lib/services/ai";
import { runBradleyFilter } from "./bradley";
import { retrieveResearchContext } from "./retrieve";
import { getIndustryTemplate, listIndustryTemplates } from "./templates";
import type {
  GenerateAdBrief,
  GeneratedVariation,
  RetrieveResult,
  StrategyRecommendation,
} from "./types";

function lengthHint(len?: "short" | "medium" | "long") {
  if (len === "short") return "Keep primary text under 90 words.";
  if (len === "long") return "Allow richer storytelling up to ~180 words.";
  return "Aim for ~100–140 words of primary text.";
}

export function recommendStrategies(input: {
  templateAngles: string[];
  templateHooks: string[];
  retrieved: RetrieveResult[];
  usp?: string;
  count?: number;
}): StrategyRecommendation[] {
  const count = Math.min(5, Math.max(2, input.count ?? 3));
  const strategies: StrategyRecommendation[] = [];

  const fromResearch = input.retrieved.slice(0, count).map((r, idx) => {
    const angle =
      r.variables?.marketingAngle ||
      input.templateAngles[idx % Math.max(1, input.templateAngles.length)] ||
      "Benefit-led";
    const hookType =
      r.variables?.hookCategory ||
      input.templateHooks[idx % Math.max(1, input.templateHooks.length)] ||
      "curiosity";
    return {
      name: `${angle.split(" ")[0] || "Strategy"} · ${hookType.replace(/_/g, " ")}`,
      angle,
      hookType,
      rationale: r.why,
      fromResearchIds: [r.researchItemId],
    };
  });

  strategies.push(...fromResearch);

  while (strategies.length < count) {
    const i = strategies.length;
    const angle = input.templateAngles[i % Math.max(1, input.templateAngles.length)] || "Clear USP";
    const hookType = input.templateHooks[i % Math.max(1, input.templateHooks.length)] || "offer_first";
    strategies.push({
      name: `${angle} · ${hookType.replace(/_/g, " ")}`,
      angle,
      hookType,
      rationale: input.usp ? `Aligned to USP: ${input.usp}` : "From industry template",
      fromResearchIds: [],
    });
  }

  // Ensure distinct strategy names
  const seen = new Set<string>();
  return strategies.slice(0, count).map((s, i) => {
    let name = s.name;
    if (seen.has(name)) name = `${name} (${i + 1})`;
    seen.add(name);
    return { ...s, name };
  });
}

function mockVariation(
  strategy: StrategyRecommendation,
  business: {
    businessName: string;
    industry: string;
    location?: string | null;
    brandTone: string;
  },
  brief: GenerateAdBrief
): GeneratedVariation {
  const loc = brief.location || business.location || "your area";
  const usp = brief.usp || business.businessName;
  const hook =
    strategy.hookType === "urgency"
      ? `Limited spots this week at ${business.businessName}`
      : strategy.hookType === "social_proof"
        ? `Locals in ${loc} choose ${business.businessName}`
        : `${usp} — starting with one clear next step`;

  const headline = hook.slice(0, 55);
  const primaryText = [
    hook + ".",
    "",
    `${business.businessName} helps ${business.industry.toLowerCase()} customers with a ${strategy.angle.toLowerCase()} approach.`,
    brief.usp ? `What sets us apart: ${brief.usp}.` : "Friendly team. Clear next steps.",
    "",
    "Tap Learn More to get started today.",
  ].join("\n");

  const bradley = runBradleyFilter({
    headline,
    primaryText,
    description: `${business.businessName} · ${business.industry}`,
    cta: "Learn More",
    industry: business.industry,
    mode: "generate",
  });

  return {
    strategyName: strategy.name,
    marketingAngle: strategy.angle,
    hookType: strategy.hookType,
    hook,
    headline,
    primaryText,
    description: `${business.businessName} · ${loc}`,
    cta: "Learn More",
    creativeConcept: `${strategy.hookType} creative featuring real ${business.industry.toLowerCase()} context`,
    visualDirection: "Authentic lifestyle photography, brand colours, clear CTA button",
    complianceScore: bradley.score,
    complianceStatus: bradley.status,
    complianceNotes: bradley.notes.join(" "),
    policyChecks: bradley.policyChecks,
  };
}

export async function runResearchPoweredGenerate(input: {
  userId: string;
  brief: GenerateAdBrief;
  save?: boolean;
}) {
  const business = await prisma.businessProfile.findUnique({ where: { userId: input.userId } });
  if (!business) throw new Error("Business profile required");

  const industry = input.brief.industry || business.industry;
  const templateId =
    input.brief.templateId ||
    `${industry.toLowerCase().replace(/\s+/g, "-")}-lead-gen`;

  const template =
    (await getIndustryTemplate(input.userId, templateId)) ||
    (await listIndustryTemplates(input.userId)).find((t) => t.industry === industry) ||
    null;

  const query = [
    industry,
    input.brief.objective || "LEAD_GENERATION",
    input.brief.usp || business.services || "",
    input.brief.location || business.location || "",
    business.targetAudience || "",
  ]
    .filter(Boolean)
    .join(" | ");

  const retrieved = await retrieveResearchContext({
    userId: input.userId,
    query,
    industry,
    objective: input.brief.objective,
    location: input.brief.location || business.location,
    language: input.brief.language || "en",
    topK: 5,
  });

  const strategies =
    input.brief.strategies && input.brief.strategies.length > 0
      ? input.brief.strategies.map((name, i) => ({
          name,
          angle: template?.angles[i % (template.angles.length || 1)] || name,
          hookType: template?.hookCategories[i % (template.hookCategories.length || 1)] || "curiosity",
          rationale: "User-selected strategy",
          fromResearchIds: retrieved[i] ? [retrieved[i].researchItemId] : [],
        }))
      : recommendStrategies({
          templateAngles: template?.angles || ["Benefit-led", "Offer-first", "Social proof"],
          templateHooks: template?.hookCategories || ["curiosity", "urgency", "social_proof"],
          retrieved,
          usp: input.brief.usp,
          count: input.brief.variationCount ?? 3,
        });

  const variationCount = Math.min(5, Math.max(1, input.brief.variationCount ?? strategies.length));
  const selectedStrategies = strategies.slice(0, variationCount);

  const ragExamples = retrieved.map((r) => ({
    headline: r.headline || "",
    primaryText: (r.primaryText || "").slice(0, 280),
    complianceScore: r.researchScore || 85,
    templateId,
  }));

  const variations: GeneratedVariation[] = [];

  for (const strategy of selectedStrategies) {
    try {
      const generated = await generateAdContent({
        businessName: business.businessName,
        industry,
        brandTone: business.brandTone,
        communicationStyle: business.communicationStyle,
        targetAudience: business.targetAudience,
        services: [business.services, input.brief.usp, lengthHint(input.brief.primaryTextLength)]
          .filter(Boolean)
          .join(" | "),
        location: input.brief.location || business.location,
        objective: input.brief.objective,
        ageMin: input.brief.ageMin,
        ageMax: input.brief.ageMax,
        gender: input.brief.gender,
        templateId,
        ragExamples,
      });

      const headline = generated.headline;
      const primaryText = generated.primaryText;
      const bradley = runBradleyFilter({
        headline,
        primaryText,
        description: generated.description,
        cta: generated.cta,
        industry,
        mode: "generate",
        baseScore: generated.complianceScore,
      });

      variations.push({
        strategyName: strategy.name,
        marketingAngle: strategy.angle,
        hookType: strategy.hookType,
        hook: strategy.name,
        headline,
        primaryText,
        description: generated.description,
        cta: generated.cta,
        creativeConcept: `${strategy.angle} concept for ${industry}`,
        visualDirection: "Brand-aligned creative matching funnel intent",
        complianceScore: bradley.score,
        complianceStatus: bradley.status,
        complianceNotes: [generated.complianceNotes, ...bradley.notes].filter(Boolean).join(" "),
        policyChecks: bradley.policyChecks.length ? bradley.policyChecks : generated.policyChecks || [],
      });
    } catch {
      variations.push(mockVariation(strategy, business, input.brief));
    }
  }

  // Distinctness: if two share strategy names, suffix
  const nameCounts = new Map<string, number>();
  for (const v of variations) {
    const n = nameCounts.get(v.strategyName) || 0;
    nameCounts.set(v.strategyName, n + 1);
    if (n > 0) v.strategyName = `${v.strategyName} · alt ${n + 1}`;
  }

  const researchContext = {
    retrieved: retrieved.map((r) => ({
      id: r.researchItemId,
      score: r.score,
      why: r.why,
      evidenceType: r.evidenceType,
      headline: r.headline,
      researchScore: r.researchScore,
      verifiedScore: r.verifiedScore,
      variables: r.variables,
    })),
    strategies: selectedStrategies,
    templateId: template?.slug || templateId,
    disclaimer: "Research scores are creative observations — not Meta-verified winners unless Insights thresholds are met.",
  };

  const saved = [];
  if (input.save !== false) {
    for (const v of variations) {
      const creative = await prisma.adCreative.create({
        data: {
          userId: input.userId,
          headline: v.headline,
          primaryText: v.primaryText,
          description: v.description,
          cta: v.cta,
          variations: JSON.stringify([]),
          audienceConfig: JSON.stringify({
            ageMin: input.brief.ageMin ?? 25,
            ageMax: input.brief.ageMax ?? 45,
            gender: input.brief.gender ?? "all",
            objective: input.brief.objective ?? "LEAD_GENERATION",
            location: input.brief.location || business.location,
            language: input.brief.language || "en",
            usp: input.brief.usp,
            landingUrl: input.brief.landingUrl,
          }),
          complianceScore: v.complianceScore,
          complianceNotes: v.complianceNotes,
          complianceStatus: v.complianceStatus,
          status: "ready",
          templateId: template?.slug || templateId,
          strategyName: v.strategyName,
          marketingAngle: v.marketingAngle,
          hookType: v.hookType,
          hook: v.hook,
          creativeConcept: v.creativeConcept,
          visualDirection: v.visualDirection,
          researchContextJson: JSON.stringify(researchContext),
          generationMetaJson: JSON.stringify({
            creativity: input.brief.creativity ?? 0.6,
            primaryTextLength: input.brief.primaryTextLength || "medium",
          }),
        },
      });
      saved.push(creative);
    }
  }

  return {
    variations,
    creatives: saved,
    researchContext,
    strategies: selectedStrategies,
    template,
  };
}
