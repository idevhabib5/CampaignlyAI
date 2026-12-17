"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ClipboardList,
  Globe,
  LoaderCircle,
  PenLine,
  Sparkles,
} from "lucide-react";
import { BrandReview } from "@/components/onboarding/brand-review";
import { BrandInspector } from "@/components/onboarding/brand-inspector";
import { LocationSearchInput } from "@/components/onboarding/location-search-input";
import {
  initialDraft,
  mergeSuggestions,
  labels,
  choices,
  steps,
  type Draft,
  type Field,
  type Method,
} from "@/lib/services/onboarding/profile";
import { validateOnboardingFields } from "@/lib/services/onboarding/validation";
import { workspaceSchema } from "@/lib/services/onboarding/workspace";
import { fetchAuthed } from "@/lib/auth-fetch";
import { request, Results, type Workspace } from "./results";

const methods = [
  {
    id: "website",
    icon: Globe,
    title: "Import my website",
    copy: "Start with a public website. We’ll look for services, location and brand details.",
  },
  {
    id: "describe",
    icon: PenLine,
    title: "Describe my business",
    copy: "Paste a business introduction or write a few sentences in your own words.",
  },
  {
    id: "guided",
    icon: ClipboardList,
    title: "Guide me step by step",
    copy: "Answer short questions yourself. You can ask AI for suggestions along the way.",
  },
] as const;
const examples: Partial<Record<Field, string>> = {
  businessName: "Momentum Fitness",
  category: "Group fitness classes",
  services: "Beginner classes and personal training. Seven-day pass for A$25.",
  targetAudience: "Local adults looking for beginner-friendly classes",
  website: "https://yourbusiness.com.au",
  industryOther: "Describe your industry",
};
const required: Field[] = [
  "businessName",
  "industry",
  "category",
  "location",
  "services",
  "targetAudience",
];

export default function Onboarding() {
  const [d, setDraft] = useState<Draft>(initialDraft());
  const [workspace, setWorkspace] = useState<Workspace>();
  const [attempt, setAttempt] = useState(0);
  const [invalidDraft, setInvalidDraft] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [applying,setApplying]=useState(false);
  const [approved, setApproved] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const queue = useRef(Promise.resolve());
  const changed = useRef(false);
  const f = d.form;
  const step = workspace ? 3 : d.step;
  const errors: Partial<Record<Field, string>> = validateOnboardingFields({
    ...f,
    complete: true,
  });
  const missing = Object.keys(errors) as Field[];
  const guided = d.method === "guided";
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 20000);
    let active = true;
    async function load() {
      try {
        const response = await fetchAuthed("/api/onboarding/workspace", {
          signal: controller.signal,
          onUnauthorized: () => {
            if (active) window.location.replace("/login");
          },
        });
        if (!active) return;
        if (response.status === 401) return;
        if (!response.ok) {
          setError(
            response.status === 503
              ? "Your workspace is still preparing. Tap retry in a moment."
              : "The profile service could not load your information.",
          );
          return;
        }
        const parsed = workspaceSchema.safeParse(await response.json());
        if (!active) return;
        if (!parsed.success) {
          setError(
            "We received an incomplete profile. Your saved information has not been changed.",
          );
          return;
        }
        const data = parsed.data;
        if (data.business?.onboardingComplete) {
          setWorkspace({ ...data, business: data.business });
        } else {
          const restored =
            data.draft ?? initialDraft(data.business ?? undefined);
          // Older drafts could contain a homepage where an image was expected.
          if (
            restored.form.logoUrl &&
            /^https?:\/\/[^/?#]+\/?$/i.test(restored.form.logoUrl)
          ) {
            restored.form.website ||= restored.form.logoUrl;
            restored.form.logoUrl = "";
          }
          setDraft(restored);
          if (data.invalidDraft) {
            setInvalidDraft(true);
            setError(
              "Your saved setup draft could not be read. Retry or continue from your business profile. New edits will replace the unreadable draft.",
            );
            return;
          }
        }
        setLoaded(true);
      } catch (e) {
        if (!active) return;
        setError(
          controller.signal.aborted
            ? "Loading took too long. Please try again."
            : e instanceof SyntaxError
              ? "The profile service returned an unreadable response."
              : "Could not reach Campaignly. Check your connection and try again.",
        );
      } finally {
        window.clearTimeout(timer);
      }
    }
    void load();
    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [attempt]);
  useEffect(() => {
    const target =
      location.hash === "#draft" || location.hash === "#preview"
        ? document.getElementById(location.hash.slice(1))
        : null;
    if (target) target.scrollIntoView({ block: "start" });
    else window.scrollTo(0, 0);
  }, [step]);
  function save(value: Draft) {
    const job = queue.current
      .catch(() => {})
      .then(async () => {
        await request({ action: "save", draft: value });
      });
    queue.current = job;
    return job;
  }
  useEffect(() => {
    if (!loaded || workspace || !changed.current || busy) return;
    let active = true;
    setStatus("Saving…");
    const timer = setTimeout(() => {
      save(d)
        .then(() => {
          if (active) setStatus("Saved");
        })
        .catch(() => {
          if (active) setStatus("Unsaved · retry before leaving");
        });
    }, 500);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [d, loaded, workspace, busy]);
  function update(patch: Partial<Draft>) {
    changed.current = true;
    setApproved(false);
    setError("");
    setDraft((prev) => ({ ...prev, ...patch }));
  }
  function edit(k: Field, value: string) {
    changed.current = true;
    setApproved(false);
    setError("");
    setDraft((prev) => ({
      ...prev,
      ...(k==="website" ? {identity:undefined} : {}),
      form: { ...prev.form, [k]: value },
      sources: { ...prev.sources, [k]: "You" },
    }));
  }
  function choose(method: Method) {
    update({
      ...(method !== d.method ? mergeSuggestions(d, {}, {}, []) : {}),
      method,
      step: 1,
    });
    setShowErrors(false);
  }
  async function submit(action: "analyse" | "confirm" | "exit") {
    if (busy || applying) return;
    setError("");
    if (action === "confirm" && (missing.length || !approved)) {
      setShowErrors(true);
      setError(
        missing.length
          ? "Complete the highlighted details."
          : "Confirm the details before continuing.",
      );
      document.getElementById(missing[0] || "approve")?.focus();
      return;
    }
    setBusy(action);
    try {
      if (action === "exit") {
        await save(d);
        location.assign("/");
        return;
      }
      if (action === "confirm") {
        await queue.current.catch(() => {});
        const result = await request({ action, approved, draft: d });
        setWorkspace({ business: result.business, confirmed: true });
        // Full navigation so the session cookie is sent and dashboard recovery can run
        // instead of a soft client transition that may bounce to /login.
        window.location.assign("/dashboard");
        return;
      }
      await save(d).catch(() => {});
      const result = await request({ action, draft: d });
      update(
        mergeSuggestions(d, result.values, result.sources, result.warnings),
      );
      setShowErrors(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy("");
    }
  }
  function field(k: Field) {
    const source = d.sources[k];
    const options = choices[k];
    const invalid = showErrors && errors[k];
    const common = {
      id: k,
      value: f[k],
      className: "input mt-1.5",
      onChange: (e: { target: { value: string } }) => edit(k, e.target.value),
      "aria-invalid": !!invalid,
    };
    return (
      <div key={k} className={k === "services" ? "sm:col-span-2" : ""}>
        <div className="flex flex-wrap items-center justify-between gap-1">
          <label htmlFor={k} className="text-sm font-semibold text-teal-950">
            {labels[k]}
            {required.includes(k) || k === "industryOther" ? " *" : ""}
          </label>
          {source &&
            (/^https:\/\//.test(source) ? (
              <a
                className="text-xs text-teal-700 underline"
                href={source}
                target="_blank"
                rel="noreferrer"
              >
                Website source
              </a>
            ) : (
              <span className="text-xs text-teal-700">{source}</span>
            ))}
        </div>
        {options ? (
          <select {...common}>
            <option value="">Select {labels[k].toLowerCase()}</option>
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        ) : k === "location" ? (
          <div className="mt-1.5">
            <LocationSearchInput
              hideLabel
              value={f.location}
              onChange={(v) => edit(k, v)}
            />
          </div>
        ) : k === "services" || k === "targetAudience" ? (
          <textarea
            {...common}
            rows={3}
            maxLength={k === "services" ? 3000 : 1000}
            placeholder={examples[k]}
          />
        ) : (
          <input {...common} maxLength={1000} placeholder={examples[k]} />
        )}
        {invalid && <p className="mt-1 text-sm text-red-700">{invalid}</p>}
      </div>
    );
  }
  const basics = (
    <>
      {field("businessName")}
      {field("industry")}
      {f.industry === "Other" && field("industryOther")}
      {field("location")}
      {field("category")}
      {field("services")}
    </>
  );
  const review = step === 2;
  return (
    <div className="min-h-screen bg-[var(--surface)] bg-dash-grid bg-grid pb-16 text-[var(--ink)]">
      <header className="border-b border-[var(--line)] bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-4">
          <Link
            href="/"
            className="font-display text-xl font-semibold text-teal-950"
          >
            Campaignly<span className="text-orange-600">.AI</span>
          </Link>
          {loaded && !workspace && (
            <div className="flex flex-wrap items-center justify-end gap-1">
              <span role="status" className="text-xs text-slate-500">
                {status}
              </span>
              <button
                className="btn-ghost"
                disabled={!!busy}
                onClick={() => submit("exit")}
              >
                Save & exit
              </button>
            </div>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-5xl break-words px-4 pt-8 sm:pt-12">
        <ol className="mb-10 grid grid-cols-4 gap-2 sm:gap-4">
          {steps.map((name, i) => (
            <li
              key={name}
              aria-current={step === i ? "step" : undefined}
              className={`border-t-[3px] pt-2 text-xs font-medium sm:text-sm ${step >= i ? "border-teal-700 text-teal-800" : "border-slate-200 text-slate-500"}`}
            >
              {step > i ? (
                <Check className="mr-1 inline" size={14} />
              ) : (
                <span className="mr-1 hidden sm:inline">0{i + 1}</span>
              )}
              {name}
            </li>
          ))}
        </ol>
        {!loaded ? (
          <section className="card mx-auto max-w-lg p-7 text-center shadow-lg shadow-teal-900/5">
            {error ? (
              <>
                <h1 className="font-display text-2xl font-semibold text-teal-950">
                  Your profile couldn’t be loaded
                </h1>
                <p role="alert" className="my-4 text-sm text-slate-600">
                  {error}
                </p>
                <div className="flex flex-wrap justify-center gap-3">
                  <button
                    className="btn-primary"
                    onClick={() => {
                      setError("");
                      setInvalidDraft(false);
                      setAttempt((n) => n + 1);
                    }}
                  >
                    Retry
                  </button>
                  {invalidDraft && (
                    <button
                      className="btn-secondary"
                      onClick={() => {
                        setError("");
                        setInvalidDraft(false);
                        setLoaded(true);
                      }}
                    >
                      Continue from saved profile
                    </button>
                  )}
                </div>
              </>
            ) : (
              <p
                role="status"
                className="flex items-center justify-center gap-3 font-medium text-teal-800"
              >
                <LoaderCircle
                  className="motion-safe:animate-spin"
                  aria-hidden="true"
                />{" "}
                Loading your profile…
              </p>
            )}
          </section>
        ) : workspace ? (
          <Results workspace={workspace} />
        ) : step === 0 ? (
          <>
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-sm font-medium text-teal-700">
                Welcome to Campaignly
              </p>
              <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight text-teal-950 sm:text-5xl">
                Let’s get to know your business.
              </h1>
              <p className="mt-4 text-slate-600">
                Start with what you have. We’ll prepare your marketing profile,
                one complimentary ad draft and a WhatsApp reply preview.
              </p>
            </div>
            <div className="mt-9 grid gap-4 md:grid-cols-3">
              {methods.map(({ id, icon: Icon, title, copy }) => (
                <button
                  key={id}
                  disabled={!!busy}
                  className="card group flex flex-col items-start p-6 text-left transition hover:border-teal-600 hover:shadow-md focus-visible:ring-2 focus-visible:ring-teal-700"
                  onClick={() => choose(id)}
                >
                  <span className="rounded-xl bg-teal-50 p-3 text-teal-700">
                    <Icon />
                  </span>
                  <span className="mt-5 text-lg font-semibold text-teal-950">
                    {title}
                  </span>
                  <span className="mb-6 mt-2 text-sm leading-relaxed text-slate-600">
                    {copy}
                  </span>
                  <ArrowRight
                    className="mt-auto text-teal-700 transition group-hover:translate-x-1"
                    size={19}
                  />
                </button>
              ))}
            </div>
            <p className="mt-6 text-center text-sm text-slate-600">
              Review everything before saving your profile. Nothing is published
              or sent.
            </p>
            {error && <p role="alert">{error}</p>}
          </>
        ) : (
          <div className="mx-auto max-w-3xl">
            <button
              className="btn-ghost mb-3 px-0"
              disabled={!!busy}
              onClick={() => update({ step: review ? 1 : 0 })}
            >
              <ArrowLeft size={16} />
              {review ? "Back to details" : "Change method"}
            </button>
            <h1 className="font-display text-3xl font-semibold text-teal-950 sm:text-4xl">
              {review
                ? "Review your business profile"
                : methods.find((m) => m.id === d.method)?.title}
            </h1>
            <p className="mb-6 mt-3 text-sm leading-relaxed text-slate-600">
              {review
                ? "Check names, prices, hours and availability. Remove any claims you cannot confirm. Fields marked * are required."
                : guided
                  ? "Start with the basics. You can complete required fields (*) on the next screen."
                  : "Use public business information only. We send the details to an AI provider to suggest editable profile fields."}
            </p>
            <fieldset
              disabled={!!busy}
              className="card min-w-0 space-y-5 p-5 sm:p-8"
            >
              {!review && !guided ? (
                d.method === "website" ? (
                  <>
                    {field("website")}
                    <p className="text-sm text-slate-500">
                      We’ll check up to six public pages on your site and stop
                      when we have enough information.
                    </p>
                  </>
                ) : (
                  <label className="block text-sm font-medium">
                    Business introduction
                    <textarea
                      rows={7}
                      maxLength={6000}
                      className="input mt-2"
                      placeholder="We run Momentum Fitness in Melbourne. We offer beginner classes and a seven-day pass for A$25."
                      value={d.description}
                      onChange={(e) => update({ description: e.target.value })}
                    />
                  </label>
                )
              ) : (
                <>
                  {review &&
                    d.warnings.map((w, i) => (
                      <p
                        className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900"
                        key={i}
                      >
                        {w}
                      </p>
                    ))}
                  {review && missing.length > 0 && (
                    <p className="text-sm font-medium text-amber-800">
                      Still needed: {missing.map((k) => labels[k]).join(", ")}
                    </p>
                  )}
                  <div className="grid gap-5 sm:grid-cols-2">
                    {basics}
                    {review && (
                      <>
                        {field("targetAudience")}
                        {field("website")}
                        {field("brandTone")}
                        {field("communicationStyle")}
                      </>
                    )}
                  </div>
                  {review && (
                    <>
                      <details
                        className="border-y border-[var(--line)] py-4"
                        open={!!f.logoUrl || !!d.sources.primary || !!f.website}
                      >
                        <summary className="cursor-pointer font-semibold text-teal-900">
                          Logo, colours and font · Optional
                        </summary>
                        <div className="mt-5 space-y-4">
                          <BrandInspector website={f.website} identity={d.identity} onApplying={setApplying} auto={d.method==="website"} onChange={(identity,logo,apply)=>{
                            update({identity});
                            if(logo)edit("logoUrl",logo);
                            if(apply && identity.colors.primary)edit("primary",identity.colors.primary.hex);
                            if(apply && identity.colors.accent)edit("secondary",identity.colors.accent.hex);
                          }}/>
                          <BrandReview
                            key={f.website}
                            website={f.website}
                            logo={f.logoUrl}
                            auto={false}
                            onConfirm={(url, colour) => {
                              edit("logoUrl", url);
                              if (colour) edit("primary", colour);
                            }}
                          />
                          <div className="grid grid-cols-2 gap-4">
                            {(["primary", "secondary"] as const).map((k) => (
                              <label key={k} className="text-sm">
                                {labels[k]}{" "}
                                <span className="font-mono text-xs text-slate-600">
                                  {f[k].toUpperCase()}
                                </span>
                                <input
                                  type="color"
                                  className="mt-1 block h-10 w-full"
                                  value={f[k]}
                                  onChange={(e) => edit(k, e.target.value)}
                                />
                              </label>
                            ))}
                          </div>
                          {field("brandFont")}
                        </div>
                      </details>
                      <label className="flex items-start gap-3 rounded-xl bg-teal-50 p-4 text-sm text-teal-950">
                        <input
                          id="approve"
                          type="checkbox"
                          className="mt-1 accent-teal-700"
                          checked={approved}
                          onChange={(e) => setApproved(e.target.checked)}
                        />
                        I confirm these business details and offers. This account will be linked to this business; its name and website domain will be locked. Use them to
                        prepare my private draft and sample reply.
                      </label>
                    </>
                  )}
                </>
              )}
              {error && (
                <p role="alert" className="text-sm text-red-700">
                  {error}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-3">
                {review ? (
                  <button
                    className="btn-primary"
                    disabled={applying}
                    onClick={() => submit("confirm")}
                  >
                    {busy === "confirm"
                      ? "Saving profile…"
                      : "Confirm & prepare workspace"}
                    <ArrowRight size={16} />
                  </button>
                ) : (
                  <>
                    <button
                      className="btn-primary"
                      disabled={
                        !guided &&
                        !(
                          d.method === "website" ? f.website : d.description
                        ).trim()
                      }
                      onClick={() => submit("analyse")}
                    >
                      {busy === "analyse" ? (
                        <>
                          <LoaderCircle className="animate-spin" size={18} />{" "}
                          Preparing suggestions…
                        </>
                      ) : (
                        <>
                          <Sparkles size={17} />
                          {d.method === "website"
                            ? "Analyse website"
                            : guided
                              ? "Suggest profile details"
                              : "Analyse description"}
                        </>
                      )}
                    </button>
                    <button
                      className="btn-secondary"
                      onClick={() => {
                        setShowErrors(false);
                        update({ step: 2 });
                      }}
                    >
                      {guided ? "Review without AI" : "Enter details manually"}
                    </button>
                  </>
                )}
              </div>
            </fieldset>
          </div>
        )}
      </main>
    </div>
  );
}
