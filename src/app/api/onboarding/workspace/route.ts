import { withBusinessState } from "@/lib/services/onboarding/business-state";
import { assertSetupOpen, identityFields, BusinessPolicyError } from "@/lib/services/onboarding/business-policy";
import { z } from "zod";
import { readStoredDraft } from "@/lib/services/onboarding/workspace";
import { AuthError, requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { jsonOk, jsonError, handleApiError } from "@/lib/api";
import { BRAND_TONES, INDUSTRIES } from "@/lib/utils";
import {
  draftSchema,
  choices,
  fields,
  type Profile,
  type Draft,
} from "@/lib/services/onboarding/profile";
import { validateOnboardingFields } from "@/lib/services/onboarding/validation";
import { discoverWebsite, websiteFailure } from "@/lib/services/onboarding/website";
import {
  extractProfileSuggestions,
  generateAdContent,
  generateGroundedWhatsAppReply,
} from "@/lib/services/ai";
import { requireEntitlement } from "@/lib/entitlements";
import { runBradleyFilter } from "@/lib/services/ads/bradley";
import { randomUUID } from "node:crypto";
import {syncIdentity} from "@/lib/services/brand/identity";

export const runtime = "nodejs";
export const maxDuration = 90;
export const dynamic = "force-dynamic";
const byOwner = (userId: string) => ({ where: { userId } });
const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save"), draft: draftSchema }),
  z.object({
    action: z.literal("confirm"),
    draft: draftSchema,
    approved: z.literal(true),
  }),
  z.object({ action: z.literal("analyse"), draft: draftSchema }),
  z.object({ action: z.literal("ad") }),
  z.object({ action: z.literal("reply") }),
]);

export async function GET() {
  try {
    const { id: userId } = await requireSession();
    const { workspace, business } = await withBusinessState(prisma, userId, async (_tx, state) => state);
    const ad = workspace?.creativeId
      ? await prisma.adCreative.findFirst({
          where: { id: workspace.creativeId, userId },
        })
      : null;
    const stored = readStoredDraft(workspace?.draft);
    if (stored.invalidDraft)
      console.warn("[onboarding] Invalid stored draft format");
    return jsonOk({
      business,
      ...stored,
      confirmed: !!workspace?.confirmedAt,
      ad,
      removed: !!workspace?.creativeId && !ad,
      reply: workspace?.reply,
    });
  } catch (e) {
    if (e instanceof AuthError || e instanceof BusinessPolicyError) return handleApiError(e);
    const code =
      e instanceof Error &&
      "code" in e &&
      typeof e.code === "string" &&
      /^P\d{4}$/.test(e.code)
        ? e.code
        : undefined;
    console.error("[onboarding] Workspace read failed", {
      error: e instanceof Error ? e.name : "Unknown",
      code,
      workspaceModelLoaded: Boolean(prisma.onboardingWorkspace),
    });
    return jsonError("Profile service unavailable", code ? 503 : 500);
  }
}

async function analyse(draft: Draft) {
  const { form, method } = draft;
  const values: Partial<Profile> = {},
    sources: Draft["sources"] = {};
  const warnings: string[] = [];
  let pages: Awaited<ReturnType<typeof discoverWebsite>> = [];
  if (method === "website") {
    try {
      pages = await discoverWebsite(form.website, undefined, warnings);
    } catch (error) {
      return jsonError(websiteFailure(error).message, 422);
    }
  }
  const home = pages[0];
  if (method === "website" && !home)
    return jsonError(
      "We could not read this public website. Try another address or enter your details manually.",
      422,
    );
  if (home) {
    values.businessName = home.title.split(/ [|–-] /)[0];

    for (const k of fields) if (values[k]) sources[k] = home.url;
  }
  const content =
    method === "website"
      ? pages.map(({ url, title, text }) => ({ url, title, text }))
      : method === "describe"
        ? draft.description
        : {
            businessName: form.businessName,
            industry: form.industry,
            location: form.location,
            services: form.services,
            category: form.category,
            targetAudience: form.targetAudience,
          };
  const suggestions = await extractProfileSuggestions(
    JSON.stringify(content),
    INDUSTRIES,
    BRAND_TONES.map((t) => t.value),
  ).catch(() => null);
  if (!suggestions)
    warnings.push(
      "AI suggestions are unavailable. Review the details below and fill in any gaps, or go back to retry.",
    );
  if (Array.isArray(suggestions?.warnings))
    warnings.push(
      ...suggestions.warnings
        .filter((w): w is string => typeof w === "string")
        .map((w) => w.slice(0, 300))
        .slice(0, 6),
    );
  for (const k of [
    "businessName",
    "industry",
    "industryOther",
    "category",
    "targetAudience",
    "location",
    "services",
    "brandTone",
  ] as const) {
    const v = suggestions?.[k];
    if (typeof v !== "string" || !v.trim() || v.length > 1000) continue;
    const match = pages.find((p) =>
      (p.title + " " + p.text).toLowerCase().includes(v.toLowerCase()),
    );
    values[k] = v.trim();
    sources[k] = match
      ? match.url
      : method === "describe" && draft.description.includes(v)
        ? "Your description"
        : "AI suggestion";
  }
  return jsonOk({ values, sources, warnings, pages: pages.map((p) => p.url) });
}

export async function POST(req: Request) {
  try {
    const { id: userId } = await requireSession();
    const data = input.parse(await req.json());
    const owner = byOwner(userId);
    const snapshot = await withBusinessState(prisma, userId, async (_tx, state) => state);
    const state = snapshot.workspace;
    if (
      data.action === "save" ||
      data.action === "confirm" ||
      data.action === "analyse"
    ) {
      assertSetupOpen(snapshot.business, state?.confirmedAt);
      if (data.action === "analyse") {
        const result = await analyse(data.draft);
        await withBusinessState(prisma, userId, async (_tx, current) => {
          assertSetupOpen(current.business, current.workspace?.confirmedAt);
        });
        return result;
      }
      if (data.action === "save") {
        await withBusinessState(prisma, userId, async (tx, current) => {
          assertSetupOpen(current.business, current.workspace?.confirmedAt);
          const draft = JSON.stringify(data.draft);
          await tx.onboardingWorkspace.upsert({
            ...owner, create: { userId, draft }, update: { draft },
          });
        });
        return jsonOk({ saved: true });
      }
      const f = data.draft.form;
      for (const k of fields) f[k] = f[k].trim();
      const errors = validateOnboardingFields({ ...f, complete: true });
      if (Object.keys(errors).length)
        return jsonError(Object.values(errors)[0] || "Check your profile.");
      for (const k of fields)
        if (choices[k] && !choices[k]?.some((o) => o.value === f[k]))
          return jsonError("Choose a valid " + k);
      if (![f.primary, f.secondary].every((v) => /^#[a-f0-9]{6}$/i.test(v)))
        return jsonError("Check your brand colours.");
      if (f.logoUrl && !/^(https?:\/\/|\/[^/])/i.test(f.logoUrl))
        return jsonError("Use a valid logo address.");
      const { primary, secondary, ...details } = f;
      const profile = {
        ...details,
        industryOther: f.industry === "Other" ? f.industryOther : null,
        brandColors: JSON.stringify({ primary, secondary, identity: syncIdentity(data.draft.identity, primary, secondary, f.logoUrl) }),
        onboardingComplete: true,
        onboardingStep: 4,
      };
      const business = await withBusinessState(prisma, userId, async (tx, current) => {
        assertSetupOpen(current.business, current.workspace?.confirmedAt);
        const identity = identityFields(f.website, f.businessName);
        await tx.onboardingWorkspace.upsert({
          ...owner,
          create: { userId, confirmedAt: new Date() },
          update: { draft: null, confirmedAt: new Date() },
        });
        return tx.businessProfile.upsert({
          ...owner,
          create: { userId, ...profile, ...identity },
          update: { ...profile, ...identity },
        });
      });
      return jsonOk({ business });
    }
    const business = await prisma.businessProfile.findUnique(owner);
    if (!business?.onboardingComplete || !state?.confirmedAt)
      return jsonError("Confirm your business profile first.", 409);
    if (data.action === "reply") {
      if (state.reply) return jsonOk({ reply: state.reply });
      const { content, source } = await generateGroundedWhatsAppReply({
        ...business,
        inbound: "Hi! What do you offer and where are you based?",
        fallback:
          "Thanks for getting in touch with " +
          business.businessName +
          "! We offer " +
          business.services +
          " in " +
          business.location +
          ".",
      });
      if (source === "mock") return jsonOk({ example: content });
      await prisma.onboardingWorkspace.updateMany({
        where: { userId, reply: null },
        data: { reply: content },
      });
      return jsonOk({
        reply: (await prisma.onboardingWorkspace.findUniqueOrThrow(owner))
          .reply,
      });
    }
    if (!state.creativeId) {
      await requireEntitlement(userId, "generate_ad");
      const generated = await generateAdContent(business).catch(() => null);
      if (
        !generated ||
        generated.source === "fallback" ||
        !generated.headline?.trim() ||
        !generated.primaryText?.trim()
      )
        return jsonError(
          "Your profile is saved. Retry the complimentary ad when AI is available.",
          503,
        );
      const { headline, primaryText, description, cta, source } = generated;
      const review = runBradleyFilter({
        headline,
        primaryText,
        description,
        cta,
        industry: business.industry,
      });
      // Claim and insert atomically. Keep the claim even after the draft is deleted.
      await prisma.$transaction(async (tx) => {
        const id = randomUUID();
        const won = await tx.onboardingWorkspace.updateMany({
          where: { userId, creativeId: null },
          data: { creativeId: id },
        });
        if (won.count)
          await tx.adCreative.create({
            data: {
              id,
              userId,
              headline,
              primaryText,
              description,
              cta,
              status: "draft",
              complianceScore: review.score,
              complianceNotes: review.notes.join(" "),
              complianceStatus: review.status,
              generationMetaJson: JSON.stringify({
                source,
                complimentary: true,
              }),
            },
          });
      });
    }
    const current = await prisma.onboardingWorkspace.findUniqueOrThrow(owner);
    const ad = await prisma.adCreative.findFirst({
      where: { userId, id: current.creativeId! },
    });
    return jsonOk({ ad, removed: !ad });
  } catch (e) {
    return handleApiError(e);
  }
}
