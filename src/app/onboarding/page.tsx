"use client";

import { FormEvent, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BRAND_FONTS,
  BRAND_TONES,
  COMMUNICATION_STYLES,
  INDUSTRIES,
  cn,
  parseJson,
} from "@/lib/utils";
import { LocationSearchInput } from "@/components/onboarding/location-search-input";
import { LogoUploadField } from "@/components/onboarding/logo-upload-field";
import {
  firstErrorStep,
  validateOnboardingFields,
  type OnboardingField,
  type OnboardingFieldErrors,
} from "@/lib/services/onboarding/validation";

type Business = {
  businessName: string;
  industry: string;
  industryOther: string | null;
  category: string | null;
  brandTone: string;
  brandFont: string;
  communicationStyle: string;
  targetAudience: string | null;
  website: string | null;
  location: string | null;
  services: string | null;
  brandColors: string | null;
  logoUrl: string | null;
  onboardingStep: number;
  onboardingComplete: boolean;
  aiRecommendations: string | null;
};

type Recs = {
  suggestedAudience?: string;
  suggestedTone?: string;
  suggestedBudget?: number;
  suggestedCategory?: string;
  tips?: string[];
  source?: string;
  model?: string;
};

const TOTAL_STEPS = 4;
const DEFAULT_PRIMARY = "#0F766E";
const DEFAULT_SECONDARY = "#F97316";

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<OnboardingFieldErrors>({});
  const [aiMode, setAiMode] = useState<"loading" | "live" | "mock_or_unconfigured">("loading");
  const [providers, setProviders] = useState<{ gemini?: boolean; groq?: boolean }>({});
  const [colorsTouched, setColorsTouched] = useState(false);
  const [recsDismissed, setRecsDismissed] = useState(false);
  const [recsEditing, setRecsEditing] = useState(false);
  const [editDraft, setEditDraft] = useState({
    suggestedAudience: "",
    suggestedTone: "",
    suggestedCategory: "",
  });
  const [form, setForm] = useState({
    businessName: "",
    industry: "Fitness",
    industryOther: "",
    category: "",
    brandTone: "professional",
    brandFont: "system",
    communicationStyle: "friendly",
    targetAudience: "",
    website: "",
    location: "",
    services: "",
    primaryColor: DEFAULT_PRIMARY,
    secondaryColor: DEFAULT_SECONDARY,
    logoUrl: "",
  });
  const [recs, setRecs] = useState<Recs | null>(null);

  useEffect(() => {
    fetch("/api/onboarding")
      .then((r) => r.json())
      .then((data) => {
        setAiMode(data.aiMode === "live" ? "live" : "mock_or_unconfigured");
        setProviders(data.providers || {});
        if (data.business) {
          const b = data.business as Business;
          const colors = parseJson<{ primary?: string; secondary?: string }>(b.brandColors, {});
          const rawStep = b.onboardingComplete ? 1 : b.onboardingStep || 1;
          setStep(Math.min(Math.max(rawStep, 1), TOTAL_STEPS));
          setForm({
            businessName: b.businessName || "",
            industry: b.industry || "Fitness",
            industryOther: b.industryOther || "",
            category: b.category || "",
            brandTone: b.brandTone || "professional",
            brandFont: b.brandFont || "system",
            communicationStyle: b.communicationStyle || "friendly",
            targetAudience: b.targetAudience || "",
            website: b.website || "",
            location: b.location || "",
            services: b.services || "",
            primaryColor: colors.primary || DEFAULT_PRIMARY,
            secondaryColor: colors.secondary || DEFAULT_SECONDARY,
            logoUrl: b.logoUrl || "",
          });
          if (colors.primary || colors.secondary) setColorsTouched(true);
          setRecs(parseJson(b.aiRecommendations, null));
        }
      })
      .catch(() => setAiMode("mock_or_unconfigured"))
      .finally(() => setLoading(false));
  }, []);

  function brandColorsJson() {
    return JSON.stringify({
      primary: form.primaryColor,
      secondary: form.secondaryColor,
    });
  }

  function clearField(key: OnboardingField) {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function applyFieldErrors(errors: OnboardingFieldErrors, jump = true) {
    setFieldErrors(errors);
    const keys = Object.keys(errors) as OnboardingField[];
    if (!keys.length) {
      setError("");
      return;
    }
    setError("Fix the highlighted fields below — each box shows what to enter.");
    if (jump) {
      const target = firstErrorStep(errors);
      if (target !== step) setStep(target);
    }
  }

  function validateClient(forStep: number, complete = false): OnboardingFieldErrors {
    return validateOnboardingFields({
      step: complete ? TOTAL_STEPS : forStep,
      complete,
      businessName: form.businessName,
      industry: form.industry,
      industryOther: form.industryOther,
      category: form.category,
      targetAudience: form.targetAudience,
      location: form.location,
      services: form.services,
    });
  }

  function inputClass(key: OnboardingField) {
    return cn("input", fieldErrors[key] && "border-red-400 focus:border-red-500 focus:ring-red-100");
  }

  function FieldHint({ field, hint }: { field: OnboardingField; hint: string }) {
    if (fieldErrors[field]) {
      return <p className="mt-1 text-xs text-red-600">{fieldErrors[field]}</p>;
    }
    return <p className="mt-1 text-[11px] text-slate-500">{hint}</p>;
  }

  async function save(opts: {
    nextStep: number;
    complete?: boolean;
    refreshRecommendations?: boolean;
  }) {
    // Validate before advancing/completing; allow back without extra checks
    if (opts.nextStep > step || opts.complete || opts.refreshRecommendations) {
      const errors = validateClient(opts.complete ? TOTAL_STEPS : step, opts.complete);
      if (Object.keys(errors).length) {
        applyFieldErrors(errors, Boolean(opts.complete));
        return;
      }
    }

    setSaving(true);
    setError("");
    setFieldErrors({});
    try {
      const res = await fetch("/api/onboarding", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName: form.businessName,
          industry: form.industry,
          industryOther: form.industryOther || undefined,
          category: form.category,
          brandTone: form.brandTone,
          brandFont: form.brandFont,
          communicationStyle: form.communicationStyle,
          targetAudience: form.targetAudience,
          website: form.website,
          location: form.location,
          services: form.services,
          brandColors: brandColorsJson(),
          logoUrl: form.logoUrl || undefined,
          step: opts.nextStep,
          complete: opts.complete,
          refreshRecommendations: opts.refreshRecommendations,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.fieldErrors && typeof data.fieldErrors === "object") {
          applyFieldErrors(data.fieldErrors as OnboardingFieldErrors, Boolean(opts.complete));
          return;
        }
        throw new Error(data.error || "Save failed");
      }
      setRecs(parseJson(data.business?.aiRecommendations, null));
      setRecsDismissed(false);
      setRecsEditing(false);
      if (opts.complete) {
        router.push("/dashboard");
        router.refresh();
        return;
      }
      setStep(opts.nextStep);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function onNext(e: FormEvent) {
    e.preventDefault();
    if (step < TOTAL_STEPS) {
      const goingToRecs = step === 3;
      await save({
        nextStep: step + 1,
        refreshRecommendations: goingToRecs,
      });
      return;
    }
    await save({ nextStep: TOTAL_STEPS, complete: true, refreshRecommendations: !recs });
  }

  async function goBack() {
    const prev = Math.max(1, step - 1);
    await save({ nextStep: prev });
  }

  async function regenerate() {
    setRecsDismissed(false);
    await save({ nextStep: step, refreshRecommendations: true });
  }

  function acceptRecommendations(source: Recs | typeof editDraft) {
    setForm((prev) => ({
      ...prev,
      targetAudience: source.suggestedAudience?.trim() || prev.targetAudience,
      brandTone: source.suggestedTone?.trim() || prev.brandTone,
      category: source.suggestedCategory?.trim() || prev.category,
    }));
    setRecsEditing(false);
    setRecsDismissed(false);
  }

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center text-slate-600">Loading onboarding...</div>
    );
  }

  return (
    <div className="min-h-screen bg-hero-mesh">
      <div className="mx-auto max-w-2xl px-4 py-10">
        <div className="inline-flex items-center gap-2">
          <Image src="/brand/logo-mark.svg" alt="" width={32} height={32} />
          <span className="font-display text-2xl font-semibold text-teal-950">
            Campaignly<span className="text-orange-600">.AI</span>
          </span>
        </div>
        <h1 className="mt-4 font-display text-3xl font-semibold text-teal-950">
          Set up your business
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Step {step} of {TOTAL_STEPS} — progress saves to your account so you can resume anytime.
        </p>
        <div className="mt-4 flex gap-2">
          {Array.from({ length: TOTAL_STEPS }, (_, i) => i + 1).map((s) => (
            <div
              key={s}
              className={`h-1.5 flex-1 rounded-full ${s <= step ? "bg-teal-700" : "bg-teal-100"}`}
            />
          ))}
        </div>
        <p className="mt-3 text-xs text-slate-500">
          AI recommendations:{" "}
          {aiMode === "loading" ? (
            <span className="font-semibold text-slate-500">Checking…</span>
          ) : aiMode === "live" ? (
            <span className="font-semibold text-emerald-700">
              Live
              {providers.gemini && providers.groq
                ? " (Gemini primary, Groq fallback)"
                : providers.gemini
                  ? " (Gemini)"
                  : " (Groq)"}
            </span>
          ) : (
            <span className="font-semibold text-amber-700">
              Not live — set GEMINI_API_KEY / GROQ_API_KEY and USE_MOCK_AI=false
            </span>
          )}
        </p>

        <form onSubmit={onNext} className="card mt-8 space-y-4 p-6">
          {error && (
            <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
              {Object.keys(fieldErrors).length > 0 && (
                <ul className="mt-2 list-disc space-y-0.5 pl-4 text-xs">
                  {(Object.entries(fieldErrors) as [OnboardingField, string][]).map(([k, msg]) => (
                    <li key={k}>{msg}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {step === 1 && (
            <>
              <h2 className="font-semibold text-teal-950">Business basics</h2>
              <p className="text-xs text-slate-500">
                Only a business name is required to continue — other fields help personalize ads later.
              </p>
              <div>
                <label className="label">Business name</label>
                <input
                  className={inputClass("businessName")}
                  aria-invalid={Boolean(fieldErrors.businessName)}
                  placeholder="e.g. Pulse Fit Studio"
                  value={form.businessName}
                  onChange={(e) => {
                    clearField("businessName");
                    setForm({ ...form, businessName: e.target.value });
                  }}
                />
                <FieldHint field="businessName" hint="Shown on ads and your dashboard." />
              </div>
              <div>
                <label className="label">Industry</label>
                <select
                  className={inputClass("industry")}
                  aria-invalid={Boolean(fieldErrors.industry)}
                  value={form.industry}
                  onChange={(e) => {
                    clearField("industry");
                    clearField("industryOther");
                    setForm({ ...form, industry: e.target.value });
                  }}
                >
                  {INDUSTRIES.map((i) => (
                    <option key={i} value={i}>
                      {i}
                    </option>
                  ))}
                </select>
                <FieldHint field="industry" hint="Pick the closest match — use Other if needed." />
              </div>
              {form.industry === "Other" && (
                <div>
                  <label className="label">Describe your industry</label>
                  <input
                    className={inputClass("industryOther")}
                    aria-invalid={Boolean(fieldErrors.industryOther)}
                    placeholder="e.g. Pet grooming"
                    value={form.industryOther}
                    onChange={(e) => {
                      clearField("industryOther");
                      setForm({ ...form, industryOther: e.target.value });
                    }}
                  />
                  <FieldHint field="industryOther" hint="Required only when Industry is Other." />
                </div>
              )}
              <div>
                <label className="label">Service category (optional for now)</label>
                <input
                  className={inputClass("category")}
                  aria-invalid={Boolean(fieldErrors.category)}
                  placeholder="e.g. Gym & Personal Training"
                  value={form.category}
                  onChange={(e) => {
                    clearField("category");
                    setForm({ ...form, category: e.target.value });
                  }}
                />
                <FieldHint
                  field="category"
                  hint="Optional while exploring — needed before you finish onboarding."
                />
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <h2 className="font-semibold text-teal-950">Brand voice & look</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label">Brand tone</label>
                  <select
                    className="input"
                    value={form.brandTone}
                    onChange={(e) => setForm({ ...form, brandTone: e.target.value })}
                  >
                    {BRAND_TONES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Communication style</label>
                  <select
                    className="input"
                    value={form.communicationStyle}
                    onChange={(e) => setForm({ ...form, communicationStyle: e.target.value })}
                  >
                    {COMMUNICATION_STYLES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Brand font</label>
                  <select
                    className="input"
                    value={form.brandFont}
                    onChange={(e) => setForm({ ...form, brandFont: e.target.value })}
                  >
                    {BRAND_FONTS.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <LogoUploadField
                logoUrl={form.logoUrl}
                colorsLocked={colorsTouched}
                onLogoChange={(url) => setForm((f) => ({ ...f, logoUrl: url }))}
                onColorsFromLogo={(colors) => {
                  setForm((f) => ({
                    ...f,
                    primaryColor: colors.primary,
                    secondaryColor: colors.secondary,
                  }));
                  setColorsTouched(true);
                }}
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label">Primary brand color</label>
                  <div className="flex gap-2">
                    <input
                      type="color"
                      className="h-11 w-14 cursor-pointer rounded border border-[var(--line)]"
                      value={form.primaryColor}
                      onChange={(e) => {
                        setColorsTouched(true);
                        setForm({ ...form, primaryColor: e.target.value });
                      }}
                    />
                    <input
                      className="input"
                      value={form.primaryColor}
                      onChange={(e) => {
                        setColorsTouched(true);
                        setForm({ ...form, primaryColor: e.target.value });
                      }}
                    />
                  </div>
                </div>
                <div>
                  <label className="label">Secondary brand color</label>
                  <div className="flex gap-2">
                    <input
                      type="color"
                      className="h-11 w-14 cursor-pointer rounded border border-[var(--line)]"
                      value={form.secondaryColor}
                      onChange={(e) => {
                        setColorsTouched(true);
                        setForm({ ...form, secondaryColor: e.target.value });
                      }}
                    />
                    <input
                      className="input"
                      value={form.secondaryColor}
                      onChange={(e) => {
                        setColorsTouched(true);
                        setForm({ ...form, secondaryColor: e.target.value });
                      }}
                    />
                  </div>
                </div>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <h2 className="font-semibold text-teal-950">Audience & services</h2>
              <p className="text-xs text-slate-500">
                You can continue to AI tips with these empty — fill them before finishing.
              </p>
              <div>
                <label className="label">Target audience (optional for now)</label>
                <textarea
                  className={cn(inputClass("targetAudience"), "min-h-[80px]")}
                  aria-invalid={Boolean(fieldErrors.targetAudience)}
                  placeholder="Who should see your ads?"
                  value={form.targetAudience}
                  onChange={(e) => {
                    clearField("targetAudience");
                    setForm({ ...form, targetAudience: e.target.value });
                  }}
                />
                <FieldHint
                  field="targetAudience"
                  hint="e.g. Busy professionals 25–40 who want evening classes."
                />
              </div>
              <LocationSearchInput
                value={form.location}
                error={fieldErrors.location}
                hint="City or service area — search or type freely."
                onChange={(location) => {
                  clearField("location");
                  setForm({ ...form, location });
                }}
              />
              <div>
                <label className="label">Services / offers (optional for now)</label>
                <textarea
                  className={cn(inputClass("services"), "min-h-[70px]")}
                  aria-invalid={Boolean(fieldErrors.services)}
                  placeholder="What do you sell or offer?"
                  value={form.services}
                  onChange={(e) => {
                    clearField("services");
                    setForm({ ...form, services: e.target.value });
                  }}
                />
                <FieldHint field="services" hint="Short phrase is fine, e.g. Personal training packages." />
              </div>
              <div>
                <label className="label">Website (optional)</label>
                <input
                  className="input"
                  type="url"
                  placeholder="https://"
                  value={form.website}
                  onChange={(e) => setForm({ ...form, website: e.target.value })}
                />
                <p className="mt-1 text-[11px] text-slate-500">Leave blank if you do not have one yet.</p>
              </div>
            </>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <h2 className="font-semibold text-teal-950">Review & AI personalization</h2>
              <div className="rounded-xl border border-[var(--line)] p-4 text-sm text-slate-600">
                <div className="font-semibold text-teal-950">Profile summary</div>
                <p className="mt-2">
                  {form.businessName} · {form.industry}
                  {form.category ? ` · ${form.category}` : ""}
                </p>
                <p className="mt-1">
                  Tone: {form.brandTone} / {form.communicationStyle}
                </p>
                <p className="mt-1">{form.location}</p>
                {form.targetAudience && <p className="mt-1">{form.targetAudience}</p>}
                <div className="mt-3 flex items-center gap-2">
                  <span
                    className="inline-block h-5 w-5 rounded"
                    style={{ background: form.primaryColor }}
                  />
                  <span
                    className="inline-block h-5 w-5 rounded"
                    style={{ background: form.secondaryColor }}
                  />
                  {form.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={form.logoUrl}
                      alt=""
                      className="h-8 w-8 rounded border border-[var(--line)] object-contain"
                    />
                  ) : null}
                  <span className="text-xs text-slate-500">Brand colors / logo for media & ads</span>
                </div>
              </div>

              {!recsDismissed && (
                <div className="rounded-xl bg-teal-50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-teal-900">AI recommendations</div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="btn-secondary text-xs"
                        disabled={saving}
                        onClick={regenerate}
                      >
                        Regenerate
                      </button>
                      {recs && (
                        <>
                          <button
                            type="button"
                            className="btn-secondary text-xs"
                            onClick={() => {
                              setEditDraft({
                                suggestedAudience: recs.suggestedAudience || "",
                                suggestedTone: recs.suggestedTone || form.brandTone,
                                suggestedCategory: recs.suggestedCategory || form.category,
                              });
                              setRecsEditing(true);
                            }}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn-primary text-xs"
                            onClick={() => acceptRecommendations(recs)}
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            className="btn-secondary text-xs"
                            onClick={() => {
                              setRecsDismissed(true);
                              setRecsEditing(false);
                            }}
                          >
                            Dismiss
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  <p className="mt-2 text-[11px] text-teal-800/80">
                    Accept fills audience / tone / category into your profile. Dismiss keeps your
                    current text unchanged.
                  </p>

                  {recsEditing ? (
                    <div className="mt-3 space-y-3">
                      <div>
                        <label className="label">Suggested audience</label>
                        <textarea
                          className="input min-h-[70px]"
                          value={editDraft.suggestedAudience}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, suggestedAudience: e.target.value })
                          }
                        />
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label className="label">Suggested tone</label>
                          <select
                            className="input"
                            value={editDraft.suggestedTone}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, suggestedTone: e.target.value })
                            }
                          >
                            {BRAND_TONES.map((t) => (
                              <option key={t.value} value={t.value}>
                                {t.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="label">Suggested category</label>
                          <input
                            className="input"
                            value={editDraft.suggestedCategory}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, suggestedCategory: e.target.value })
                            }
                          />
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          className="btn-primary text-xs"
                          onClick={() => acceptRecommendations(editDraft)}
                        >
                          Apply edits
                        </button>
                        <button
                          type="button"
                          className="btn-secondary text-xs"
                          onClick={() => setRecsEditing(false)}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : recs ? (
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-teal-900/80">
                      {recs.suggestedAudience && <li>Audience: {recs.suggestedAudience}</li>}
                      {recs.suggestedTone && <li>Suggested tone: {recs.suggestedTone}</li>}
                      {recs.suggestedBudget && (
                        <li>Suggested daily budget: ${recs.suggestedBudget}</li>
                      )}
                      {recs.suggestedCategory && <li>Category: {recs.suggestedCategory}</li>}
                      {recs.tips?.map((t) => (
                        <li key={t}>{t}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-sm text-teal-800">
                      Generating tips for your first Meta campaign…
                    </p>
                  )}
                  {recs?.source && (
                    <p className="mt-3 text-xs text-teal-800/70">
                      Source: {recs.source}
                      {recs.model ? ` (${recs.model})` : ""}
                    </p>
                  )}
                </div>
              )}
              {recsDismissed && (
                <div className="rounded-xl border border-dashed border-teal-200 p-4 text-sm text-slate-600">
                  Recommendations dismissed — your entered values were kept.{" "}
                  <button
                    type="button"
                    className="font-semibold text-teal-700 underline"
                    onClick={() => setRecsDismissed(false)}
                  >
                    Show again
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-between pt-2">
            <button
              type="button"
              className="btn-secondary"
              disabled={step === 1 || saving}
              onClick={goBack}
            >
              Back
            </button>
            <button className="btn-primary" disabled={saving}>
              {saving
                ? "Saving..."
                : step === TOTAL_STEPS
                  ? "Finish & open dashboard"
                  : step === 3
                    ? "Generate AI tips"
                    : "Continue"}
            </button>
          </div>
        </form>

        <p className="mt-4 text-center text-xs text-slate-500">
          Already finished? Edit anytime in{" "}
          <Link href="/dashboard/settings" className="font-semibold text-teal-700">
            Settings
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
