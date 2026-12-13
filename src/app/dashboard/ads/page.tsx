"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { INDUSTRIES } from "@/lib/utils";

type Creative = {
  id: string;
  headline: string;
  primaryText: string;
  description: string | null;
  cta: string;
  complianceScore: number;
  complianceNotes: string | null;
  complianceStatus?: string | null;
  status: string;
  templateId?: string | null;
  strategyName?: string | null;
  marketingAngle?: string | null;
  hookType?: string | null;
  creativeConcept?: string | null;
  visualDirection?: string | null;
  createdAt: string;
};

type Strategy = {
  name: string;
  angle: string;
  hookType: string;
  rationale: string;
  fromResearchIds: string[];
};

type Variation = {
  strategyName: string;
  marketingAngle: string;
  hookType: string;
  hook: string;
  headline: string;
  primaryText: string;
  description: string;
  cta: string;
  creativeConcept: string;
  visualDirection: string;
  complianceScore: number;
  complianceStatus: "pass" | "warn" | "fail";
  complianceNotes: string;
  policyChecks: string[];
};

type ResearchHit = {
  id: string;
  why: string;
  evidenceType: string;
  headline: string | null;
  researchScore: number | null;
  verifiedScore: number | null;
  variables?: Record<string, unknown> | null;
};

type Template = {
  id: string;
  slug: string;
  name: string;
  industry: string;
  angles: string[];
  hookCategories: string[];
};

export default function AdsPage() {
  const [creatives, setCreatives] = useState<Creative[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [aiMode, setAiMode] = useState<"live" | "mock_or_unconfigured">("mock_or_unconfigured");
  const [providers, setProviders] = useState<{ gemini?: boolean; groq?: boolean }>({});
  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [selectedStrategies, setSelectedStrategies] = useState<string[]>([]);
  const [researchHits, setResearchHits] = useState<ResearchHit[]>([]);
  const [expandedResearch, setExpandedResearch] = useState<string | null>(null);
  const [variations, setVariations] = useState<Variation[]>([]);
  const [savedCreatives, setSavedCreatives] = useState<Creative[]>([]);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [editDraft, setEditDraft] = useState<{ id: string; headline: string; primaryText: string } | null>(
    null
  );
  const [form, setForm] = useState({
    objective: "LEAD_GENERATION",
    industry: "Fitness",
    location: "",
    language: "en",
    usp: "",
    landingUrl: "",
    ageMin: 25,
    ageMax: 45,
    gender: "all",
    templateId: "fitness-lead-gen",
    variationCount: 3,
    creativity: 0.6,
    primaryTextLength: "medium" as "short" | "medium" | "long",
  });

  async function load() {
    const [adsRes, tplRes] = await Promise.all([fetch("/api/ads"), fetch("/api/ads/templates")]);
    const adsData = await adsRes.json();
    const tplData = await tplRes.json();
    setCreatives(adsData.creatives || []);
    setAiMode(adsData.aiMode === "live" ? "live" : "mock_or_unconfigured");
    setProviders(adsData.providers || {});
    setTemplates(tplData.templates || []);
    setLoading(false);
  }

  useEffect(() => {
    load().catch(() => setLoading(false));
  }, []);

  const activeTemplate = useMemo(
    () => templates.find((t) => t.slug === form.templateId) || null,
    [templates, form.templateId]
  );

  function toggleStrategy(name: string) {
    setSelectedStrategies((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]
    );
  }

  async function previewStrategies() {
    setError("");
    try {
      const res = await fetch("/api/ads/knowledge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "retrieve",
          query: [form.industry, form.objective, form.usp, form.location].filter(Boolean).join(" | "),
          industry: form.industry,
          objective: form.objective,
          location: form.location || undefined,
          topK: 5,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Retrieve failed");
      const hits: ResearchHit[] = (data.results || []).map(
        (r: {
          researchItemId: string;
          why: string;
          evidenceType: string;
          headline: string | null;
          researchScore: number | null;
          verifiedScore: number | null;
          variables?: Record<string, unknown> | null;
        }) => ({
          id: r.researchItemId,
          why: r.why,
          evidenceType: r.evidenceType,
          headline: r.headline,
          researchScore: r.researchScore,
          verifiedScore: r.verifiedScore,
          variables: r.variables,
        })
      );
      setResearchHits(hits);

      const angles = activeTemplate?.angles || ["Benefit-led", "Offer-first", "Social proof"];
      const hooks = activeTemplate?.hookCategories || ["curiosity", "urgency", "social_proof"];
      const next: Strategy[] = angles.slice(0, 3).map((angle, i) => ({
        name: `${angle} · ${(hooks[i % hooks.length] || "curiosity").replace(/_/g, " ")}`,
        angle,
        hookType: hooks[i % hooks.length] || "curiosity",
        rationale: hits[i]?.why || "From industry template",
        fromResearchIds: hits[i] ? [hits[i].id] : [],
      }));
      setStrategies(next);
      setSelectedStrategies(next.map((s) => s.name));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Strategy preview failed");
    }
  }

  async function generate(e: FormEvent) {
    e.preventDefault();
    setGenerating(true);
    setError("");
    try {
      const res = await fetch("/api/ads/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          strategies: selectedStrategies.length ? selectedStrategies : undefined,
          save: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Generation failed");
      setVariations(data.variations || []);
      setSavedCreatives(data.creatives || []);
      setStrategies(data.strategies || strategies);
      setResearchHits(data.researchContext?.retrieved || researchHits);
      setAiMode(data.aiMode === "live" ? "live" : "mock_or_unconfigured");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Generation failed");
    } finally {
      setGenerating(false);
    }
  }

  async function removeCreative(id: string) {
    if (!confirm("Delete this advertisement?")) return;
    setBusyId(id);
    setError("");
    try {
      const res = await fetch(`/api/ads?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete failed");
      setSavedCreatives((prev) => prev.filter((c) => c.id !== id));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusyId(null);
    }
  }

  async function copyText(text: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      setError("Could not copy to clipboard");
    }
  }

  async function sendToDraft(creativeId: string) {
    setBusyId(creativeId);
    try {
      const res = await fetch("/api/ads/variations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send_to_campaign_draft", creativeId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Draft failed");
      window.location.href = `/dashboard/campaigns?creativeId=${creativeId}`;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Draft failed");
      setBusyId(null);
    }
  }

  async function saveEdit() {
    if (!editDraft) return;
    setBusyId(editDraft.id);
    try {
      const res = await fetch("/api/ads/variations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editDraft),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");
      setSavedCreatives((prev) => prev.map((c) => (c.id === data.creative.id ? data.creative : c)));
      setCreatives((prev) => prev.map((c) => (c.id === data.creative.id ? data.creative : c)));
      setEditDraft(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusyId(null);
    }
  }

  function complianceTone(status?: string | null) {
    if (status === "fail") return "bg-red-100 text-red-800";
    if (status === "warn") return "bg-amber-100 text-amber-900";
    return "bg-emerald-100 text-emerald-800";
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Ad Generator"
        description="Research-powered strategies, Bradley Filter compliance, and editable Meta-ready variations."
        actions={
          <Link href="/dashboard/ads/research" className="btn-secondary text-sm">
            Ad Intelligence Library
          </Link>
        }
      />

      <p className="text-xs text-slate-500">
        AI:{" "}
        {aiMode === "live" ? (
          <span className="font-semibold text-emerald-700">
            Live
            {providers.gemini ? " (Gemini)" : providers.groq ? " (Groq)" : ""}
          </span>
        ) : (
          <span className="font-semibold text-amber-700">Mock / unconfigured</span>
        )}
      </p>

      {error ? <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div> : null}

      {/* Section A — Campaign info */}
      <section className="card space-y-4 p-5">
        <h2 className="font-semibold text-teal-950">A. Campaign info</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="label">Industry template</label>
            <select
              className="input"
              value={form.templateId}
              onChange={(e) => {
                const slug = e.target.value;
                const t = templates.find((x) => x.slug === slug);
                setForm((f) => ({
                  ...f,
                  templateId: slug,
                  industry: t?.industry || f.industry,
                }));
              }}
            >
              {(templates.length ? templates : [{ slug: form.templateId, name: form.templateId, industry: form.industry }]).map(
                (t) => (
                  <option key={t.slug} value={t.slug}>
                    {t.name} ({t.industry})
                  </option>
                )
              )}
            </select>
          </div>
          <div>
            <label className="label">Objective</label>
            <select
              className="input"
              value={form.objective}
              onChange={(e) => setForm({ ...form, objective: e.target.value })}
            >
              <option value="LEAD_GENERATION">Lead generation</option>
              <option value="TRAFFIC">Traffic</option>
              <option value="AWARENESS">Awareness</option>
              <option value="SALES">Sales</option>
            </select>
          </div>
          <div>
            <label className="label">Industry</label>
            <select
              className="input"
              value={form.industry}
              onChange={(e) => setForm({ ...form, industry: e.target.value })}
            >
              {INDUSTRIES.map((i) => (
                <option key={i} value={i}>
                  {i}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Location</label>
            <input
              className="input"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              placeholder="e.g. Austin, TX"
            />
          </div>
          <div>
            <label className="label">USP</label>
            <input
              className="input"
              value={form.usp}
              onChange={(e) => setForm({ ...form, usp: e.target.value })}
              placeholder="Unique selling point"
            />
          </div>
          <div>
            <label className="label">Landing URL</label>
            <input
              className="input"
              value={form.landingUrl}
              onChange={(e) => setForm({ ...form, landingUrl: e.target.value })}
              placeholder="https://"
            />
          </div>
          <div>
            <label className="label">Language</label>
            <select
              className="input"
              value={form.language}
              onChange={(e) => setForm({ ...form, language: e.target.value })}
            >
              <option value="en">English</option>
              <option value="es">Spanish</option>
            </select>
          </div>
          <div>
            <label className="label">Age min</label>
            <input
              className="input"
              type="number"
              value={form.ageMin}
              onChange={(e) => setForm({ ...form, ageMin: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="label">Age max</label>
            <input
              className="input"
              type="number"
              value={form.ageMax}
              onChange={(e) => setForm({ ...form, ageMax: Number(e.target.value) })}
            />
          </div>
        </div>
        <button type="button" className="btn-secondary" onClick={previewStrategies}>
          Suggest strategies from research
        </button>
      </section>

      {/* Section B — Strategy chips */}
      <section className="card space-y-3 p-5">
        <h2 className="font-semibold text-teal-950">B. Strategy recommendations</h2>
        {strategies.length === 0 ? (
          <p className="text-sm text-slate-500">
            Run “Suggest strategies from research” or generate — AI will recommend angles from your library.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {strategies.map((s) => {
              const on = selectedStrategies.includes(s.name);
              return (
                <button
                  key={s.name}
                  type="button"
                  onClick={() => toggleStrategy(s.name)}
                  className={`rounded-full border px-3 py-1.5 text-sm transition ${
                    on
                      ? "border-teal-700 bg-teal-50 text-teal-900"
                      : "border-slate-200 bg-white text-slate-600 hover:border-teal-300"
                  }`}
                  title={s.rationale}
                >
                  {s.name}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Section C — Research insights */}
      <section className="card space-y-3 p-5">
        <h2 className="font-semibold text-teal-950">C. Research insights</h2>
        {researchHits.length === 0 ? (
          <p className="text-sm text-slate-500">
            Retrieved examples and why they matched will appear here after strategy suggest or generate.
          </p>
        ) : (
          <ul className="space-y-2">
            {researchHits.map((r) => (
              <li key={r.id} className="rounded-lg border border-slate-100 px-3 py-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-slate-900">{r.headline || "Untitled"}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{r.why}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {r.evidenceType.replace(/_/g, " ")}
                      {r.researchScore != null ? ` · research ${r.researchScore}` : ""}
                      {r.verifiedScore != null ? ` · verified ${r.verifiedScore}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="text-xs text-teal-700 hover:underline"
                    onClick={() => setExpandedResearch(expandedResearch === r.id ? null : r.id)}
                  >
                    {expandedResearch === r.id ? "Hide" : "Variables"}
                  </button>
                </div>
                {expandedResearch === r.id && r.variables ? (
                  <dl className="mt-2 grid grid-cols-2 gap-1 text-xs">
                    {Object.entries(r.variables)
                      .filter(([, v]) => v != null && typeof v !== "object")
                      .slice(0, 10)
                      .map(([key, v]) => (
                        <div key={key}>
                          <dt className="text-slate-400 inline">{key}: </dt>
                          <dd className="inline text-slate-700">{String(v)}</dd>
                        </div>
                      ))}
                  </dl>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-slate-400">
          Research scores are creative observations. Public Ad Library ads are never labeled verified winners.
        </p>
      </section>

      {/* Section D — Generation settings */}
      <form onSubmit={generate} className="card space-y-4 p-5">
        <h2 className="font-semibold text-teal-950">D. Generation settings</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="label">Variations</label>
            <input
              className="input"
              type="number"
              min={1}
              max={5}
              value={form.variationCount}
              onChange={(e) => setForm({ ...form, variationCount: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="label">Primary text length</label>
            <select
              className="input"
              value={form.primaryTextLength}
              onChange={(e) =>
                setForm({
                  ...form,
                  primaryTextLength: e.target.value as "short" | "medium" | "long",
                })
              }
            >
              <option value="short">Short</option>
              <option value="medium">Medium</option>
              <option value="long">Long</option>
            </select>
          </div>
          <div>
            <label className="label">Creativity ({form.creativity.toFixed(1)})</label>
            <input
              className="w-full"
              type="range"
              min={0}
              max={1}
              step={0.1}
              value={form.creativity}
              onChange={(e) => setForm({ ...form, creativity: Number(e.target.value) })}
            />
          </div>
        </div>
        <button className="btn-primary w-full sm:w-auto" disabled={generating}>
          {generating ? "Generating…" : "Generate ad variations"}
        </button>
      </form>

      {/* Results */}
      {(variations.length > 0 || savedCreatives.length > 0) && (
        <section className="space-y-3">
          <h2 className="font-semibold text-teal-950">Results</h2>
          <p className="text-xs text-amber-800 bg-amber-50 rounded-md px-2 py-1.5 inline-block">
            Bradley Filter is an internal check — not Meta approval.
          </p>
          <div className="grid gap-4 lg:grid-cols-2">
            {(savedCreatives.length
              ? savedCreatives.map((c, i) => ({
                  id: c.id,
                  strategyName: c.strategyName || variations[i]?.strategyName || `Variation ${i + 1}`,
                  headline: c.headline,
                  primaryText: c.primaryText,
                  cta: c.cta,
                  complianceScore: c.complianceScore,
                  complianceStatus: (c.complianceStatus as Variation["complianceStatus"]) || "pass",
                  complianceNotes: c.complianceNotes || "",
                  marketingAngle: c.marketingAngle || variations[i]?.marketingAngle || "",
                  creativeConcept: c.creativeConcept || variations[i]?.creativeConcept || "",
                  visualDirection: c.visualDirection || variations[i]?.visualDirection || "",
                  policyChecks: variations[i]?.policyChecks || [],
                }))
              : variations.map((v, i) => ({ id: `local-${i}`, ...v }))
            ).map((card) => (
              <article key={card.id} className="card p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-teal-700">
                      {card.strategyName}
                    </p>
                    <h3 className="font-semibold text-slate-900 mt-1">{card.headline}</h3>
                  </div>
                  <span className={`badge ${complianceTone(card.complianceStatus)}`}>
                    {card.complianceStatus} · {card.complianceScore}
                  </span>
                </div>
                {editDraft?.id === card.id ? (
                  <div className="space-y-2">
                    <input
                      className="input"
                      value={editDraft.headline}
                      onChange={(e) => setEditDraft({ ...editDraft, headline: e.target.value })}
                    />
                    <textarea
                      className="input min-h-[100px]"
                      value={editDraft.primaryText}
                      onChange={(e) => setEditDraft({ ...editDraft, primaryText: e.target.value })}
                    />
                    <div className="flex gap-2">
                      <button type="button" className="btn-primary text-sm" onClick={saveEdit}>
                        Save
                      </button>
                      <button type="button" className="btn-secondary text-sm" onClick={() => setEditDraft(null)}>
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-slate-700 whitespace-pre-wrap">{card.primaryText}</p>
                )}
                <p className="text-xs text-slate-500">CTA: {card.cta}</p>
                {card.creativeConcept ? (
                  <p className="text-xs text-slate-500">Concept: {card.creativeConcept}</p>
                ) : null}
                {card.complianceNotes ? (
                  <p className="text-xs text-amber-900/90 bg-amber-50 rounded-md px-2 py-1.5">
                    {card.complianceNotes}
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  {!card.id.startsWith("local-") ? (
                    <>
                      <button
                        type="button"
                        className="btn-secondary text-xs"
                        onClick={() =>
                          setEditDraft({
                            id: card.id,
                            headline: card.headline,
                            primaryText: card.primaryText,
                          })
                        }
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn-secondary text-xs"
                        onClick={() =>
                          copyText(`${card.headline}\n\n${card.primaryText}\n\nCTA: ${card.cta}`)
                        }
                      >
                        Copy
                      </button>
                      <button
                        type="button"
                        className="btn-secondary text-xs"
                        onClick={() =>
                          setCompareIds((prev) =>
                            prev.includes(card.id)
                              ? prev.filter((x) => x !== card.id)
                              : prev.length < 5
                                ? [...prev, card.id]
                                : prev
                          )
                        }
                      >
                        {compareIds.includes(card.id) ? "Compared" : "Compare"}
                      </button>
                      <button
                        type="button"
                        className="btn-secondary text-xs"
                        disabled={busyId === card.id}
                        onClick={() => sendToDraft(card.id)}
                      >
                        Send to campaign draft
                      </button>
                      <Link
                        href={`/dashboard/campaigns?creativeId=${card.id}`}
                        className="btn-primary text-xs inline-flex"
                      >
                        Use in campaign
                      </Link>
                    </>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
          {compareIds.length >= 2 ? (
            <div className="card p-4">
              <h3 className="text-sm font-semibold text-teal-950 mb-2">Compare selection</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {creatives
                  .filter((c) => compareIds.includes(c.id))
                  .map((c) => (
                    <div key={c.id} className="rounded-lg border border-slate-100 p-3 text-sm">
                      <p className="font-medium">{c.strategyName || c.headline}</p>
                      <p className="text-xs text-slate-500 mt-1">
                        {c.marketingAngle || "—"} · score {c.complianceScore}
                      </p>
                      <p className="mt-2 text-slate-700 line-clamp-4">{c.primaryText}</p>
                    </div>
                  ))}
              </div>
            </div>
          ) : null}
        </section>
      )}

      <div>
        <h2 className="mb-3 font-semibold text-teal-950">Saved advertisements</h2>
        {loading ? (
          <div className="text-sm text-slate-500">Loading...</div>
        ) : creatives.length === 0 ? (
          <EmptyState
            title="No ads yet"
            description="Generate your first AI advertisement to populate this library."
          />
        ) : (
          <div className="card overflow-hidden">
            <div className="divide-y divide-[var(--line)]">
              {creatives.map((c) => (
                <div
                  key={c.id}
                  className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="font-medium text-slate-900">{c.headline}</div>
                    <div className="text-xs text-slate-500">
                      Score {c.complianceScore}
                      {c.strategyName ? ` · ${c.strategyName}` : ""}
                      {c.templateId ? ` · ${c.templateId}` : ""} ·{" "}
                      {new Date(c.createdAt).toLocaleString()}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={c.status.toUpperCase()} />
                    <Link href={`/dashboard/campaigns?creativeId=${c.id}`} className="btn-secondary">
                      Use in campaign
                    </Link>
                    <button
                      type="button"
                      className="btn-secondary text-red-700"
                      disabled={busyId === c.id}
                      onClick={() => removeCreative(c.id)}
                    >
                      {busyId === c.id ? "Deleting..." : "Delete"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
