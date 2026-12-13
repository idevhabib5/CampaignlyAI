import { prisma } from "@/lib/db";

function parseArr(json: string): string[] {
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
}

export function serializeTemplate(row: {
  id: string;
  userId: string | null;
  slug: string;
  name: string;
  industry: string;
  audiencesJson: string;
  problemsJson: string;
  desiresJson: string;
  anglesJson: string;
  hookCategoriesJson: string;
  offerTypesJson: string;
  ctasJson: string;
  creativeFormatsJson: string;
  funnelStrategiesJson: string;
  complianceNotesJson: string;
  isSystem: boolean;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: row.id,
    userId: row.userId,
    slug: row.slug,
    name: row.name,
    industry: row.industry,
    audiences: parseArr(row.audiencesJson),
    problems: parseArr(row.problemsJson),
    desires: parseArr(row.desiresJson),
    angles: parseArr(row.anglesJson),
    hookCategories: parseArr(row.hookCategoriesJson),
    offerTypes: parseArr(row.offerTypesJson),
    ctas: parseArr(row.ctasJson),
    creativeFormats: parseArr(row.creativeFormatsJson),
    funnelStrategies: parseArr(row.funnelStrategiesJson),
    complianceNotes: parseArr(row.complianceNotesJson),
    isSystem: row.isSystem,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** System templates + optional per-user overrides (user row wins for same slug). */
export async function listIndustryTemplates(userId: string) {
  const rows = await prisma.industryTemplate.findMany({
    where: {
      OR: [{ isSystem: true, userId: null }, { userId }],
    },
    orderBy: [{ industry: "asc" }, { name: "asc" }],
  });

  const bySlug = new Map<string, (typeof rows)[number]>();
  for (const row of rows) {
    if (row.isSystem && !row.userId) {
      if (!bySlug.has(row.slug)) bySlug.set(row.slug, row);
    }
  }
  for (const row of rows) {
    if (row.userId === userId) {
      bySlug.set(row.slug, row);
    }
  }

  return [...bySlug.values()].map(serializeTemplate);
}

export async function getIndustryTemplate(userId: string, idOrSlug: string) {
  const own = await prisma.industryTemplate.findFirst({
    where: {
      userId,
      OR: [{ id: idOrSlug }, { slug: idOrSlug }],
    },
  });
  if (own) return serializeTemplate(own);

  const system = await prisma.industryTemplate.findFirst({
    where: {
      isSystem: true,
      userId: null,
      OR: [{ id: idOrSlug }, { slug: idOrSlug }],
    },
  });
  return system ? serializeTemplate(system) : null;
}

export async function upsertUserTemplateCustomization(
  userId: string,
  slug: string,
  patch: Partial<{
    name: string;
    audiences: string[];
    problems: string[];
    desires: string[];
    angles: string[];
    hookCategories: string[];
    offerTypes: string[];
    ctas: string[];
    creativeFormats: string[];
    funnelStrategies: string[];
    complianceNotes: string[];
  }>
) {
  const base =
    (await prisma.industryTemplate.findFirst({ where: { userId, slug } })) ||
    (await prisma.industryTemplate.findFirst({
      where: { isSystem: true, userId: null, slug },
    }));

  if (!base) throw new Error("Template not found");

  const data = {
    name: patch.name ?? base.name,
    industry: base.industry,
    audiencesJson: JSON.stringify(patch.audiences ?? parseArr(base.audiencesJson)),
    problemsJson: JSON.stringify(patch.problems ?? parseArr(base.problemsJson)),
    desiresJson: JSON.stringify(patch.desires ?? parseArr(base.desiresJson)),
    anglesJson: JSON.stringify(patch.angles ?? parseArr(base.anglesJson)),
    hookCategoriesJson: JSON.stringify(patch.hookCategories ?? parseArr(base.hookCategoriesJson)),
    offerTypesJson: JSON.stringify(patch.offerTypes ?? parseArr(base.offerTypesJson)),
    ctasJson: JSON.stringify(patch.ctas ?? parseArr(base.ctasJson)),
    creativeFormatsJson: JSON.stringify(patch.creativeFormats ?? parseArr(base.creativeFormatsJson)),
    funnelStrategiesJson: JSON.stringify(patch.funnelStrategies ?? parseArr(base.funnelStrategiesJson)),
    complianceNotesJson: JSON.stringify(patch.complianceNotes ?? parseArr(base.complianceNotesJson)),
  };

  const row = await prisma.industryTemplate.upsert({
    where: { userId_slug: { userId, slug } },
    create: {
      userId,
      slug,
      isSystem: false,
      ...data,
    },
    update: data,
  });

  return serializeTemplate(row);
}
