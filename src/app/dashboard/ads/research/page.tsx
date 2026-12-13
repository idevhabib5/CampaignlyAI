"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/ui";
import { INDUSTRIES, cn } from "@/lib/utils";

type ResearchItem = {
  id: string;
  sourceType: string;
  name: string | null;
  industry: string | null;
  advertiser: string | null;
  headline: string | null;
  primaryText: string | null;
  cta: string | null;
  status: string;
  researchScore: number | null;
  verifiedScore: number | null;
  evidenceType: string;
  creativeFormat: string | null;
  country: string | null;
  verifiedWinnerBadge: boolean;
  variables?: Record<string, unknown> | null;
  notes?: string | null;
};

const SOURCE_LABELS: Record<string, string> = {
  META_AD_LIBRARY: "Ad Library",
  META_INSIGHTS: "Insights",
  MANUAL: "Manual",
  EXTERNAL: "External",
};

function sourceTone(sourceType: string) {
  if (sourceType === "MANUAL") return "bg-indigo-50 text-indigo-800";
  if (sourceType === "META_INSIGHTS") return "bg-teal-50 text-teal-800";
  if (sourceType === "META_AD_LIBRARY") return "bg-sky-50 text-sky-800";
  return "bg-slate-100 text-slate-700";
}

export default function AdResearchPage() {
  const [items, setItems] = useState<ResearchItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [selected, setSelected] = useState<ResearchItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [searchHits, setSearchHits] = useState<
    Array<{
      externalId: string;
      advertiser: string;
      headline: string;
      primaryText: string;
      cta: string;
      industry?: string;
      country: string;
      creativeFormat: string;
      platforms: string[];
      sourceUrl?: string;
      live: boolean;
    }>
  >([]);
  const [credentialsRequired, setCredentialsRequired] = useState(false);
  const [searchMode, setSearchMode] = useState<"fixture" | "live" | null>(null);
  const [filters, setFilters] = useState({
    q: "",
    industry: "",
    sourceType: "",
    status: "",
  });
  const [manual, setManual] = useState({
    headline: "",
    primaryText: "",
    industry: "Fitness",
    cta: "Learn More",
  });
  const [libraryQuery, setLibraryQuery] = useState("fitness");

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (filters.q) params.set("q", filters.q);
    if (filters.industry) params.set("industry", filters.industry);
    if (filters.sourceType) params.set("sourceType", filters.sourceType);
    if (filters.status) params.set("status", filters.status);
    const res = await fetch(`/api/ads/research?${params.toString()}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to load");
    setItems(data.items || []);
    setLoading(false);
  }, [filters]);

  useEffect(() => {
    load().catch((err) => {
      setError(err instanceof Error ? err.message : "Failed to load");
      setLoading(false);
    });
  }, [load]);

  async function searchLibrary(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/ads/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "search",
          query: libraryQuery,
          industry: filters.industry || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Search failed");
      setSearchHits(data.hits || []);
      setCredentialsRequired(Boolean(data.credentialsRequired));
      setSearchMode(data.mode || null);
      if (data.message) setMessage(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed");
    } finally {
      setBusy(false);
    }
  }

  async function importHit(hit: (typeof searchHits)[number]) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/ads/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "import",
          externalId: hit.externalId,
          advertiser: hit.advertiser,
          headline: hit.headline,
          primaryText: hit.primaryText,
          cta: hit.cta,
          industry: hit.industry || filters.industry || undefined,
          country: hit.country,
          creativeFormat: hit.creativeFormat,
          platforms: hit.platforms,
          sourceUrl: hit.sourceUrl,
          sourceType: "META_AD_LIBRARY",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Import failed");
      setMessage("Imported into your Ad Intelligence Library");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed");
    } finally {
      setBusy(false);
    }
  }

  async function saveManual(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/ads/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(manual),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");
      setManual({ headline: "", primaryText: "", industry: "Fitness", cta: "Learn More" });
      setMessage("Manual example saved");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }

  async function patchItem(id: string, action: string) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/ads/research/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      if (selected?.id === id) setSelected(data.item);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusy(false);
    }
  }

  async function openDetail(id: string) {
    const res = await fetch(`/api/ads/research/${id}`);
    const data = await res.json();
    if (res.ok) setSelected(data.item);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Ad Intelligence Library"
        description="Research Meta ads and manual examples. Scores are creative observations — not proven winners unless Insights verifies them."
        actions={
          <Link href="/dashboard/ads" className="btn-secondary shrink-0 text-sm whitespace-nowrap">
            Open AI Ad Generator
          </Link>
        }
      />

      {error ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
      {message ? <p className="rounded-lg bg-teal-50 px-3 py-2 text-sm text-teal-800">{message}</p> : null}

      <section className="grid items-start gap-4 xl:grid-cols-5">
        <form onSubmit={searchLibrary} className="card space-y-4 p-5 xl:col-span-3">
          <div>
            <h2 className="text-base font-semibold text-teal-950">Search Meta Ad Library</h2>
            <p className="mt-1 text-xs text-slate-500">
              Find public ads to study. Import stores a copy in your private library.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              className="input min-w-0 flex-1 !w-auto"
              value={libraryQuery}
              onChange={(e) => setLibraryQuery(e.target.value)}
              placeholder="Search terms"
            />
            <button type="submit" className="btn-primary shrink-0 sm:w-auto" disabled={busy}>
              {busy ? "Searching…" : "Search"}
            </button>
          </div>
          {credentialsRequired ? (
            <p className="rounded-md bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900">
              Credentials required for live Ad Library. Showing fixtures
              {searchMode ? ` (${searchMode})` : ""}. Set{" "}
              <code className="rounded bg-amber-100 px-1">META_AD_LIBRARY_ACCESS_TOKEN</code> and{" "}
              <code className="rounded bg-amber-100 px-1">USE_MOCK_META=false</code>.
            </p>
          ) : null}
          {searchHits.length > 0 ? (
            <ul className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {searchHits.map((hit) => (
                <li
                  key={hit.externalId}
                  className="flex flex-col gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-900">{hit.headline}</p>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">
                      {hit.primaryText}
                    </p>
                    <p className="mt-1.5 text-[11px] text-slate-400">
                      {hit.advertiser} · {hit.live ? "live" : "fixture"}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn-secondary shrink-0 self-start text-xs"
                    disabled={busy}
                    onClick={() => importHit(hit)}
                  >
                    Import
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </form>

        <form onSubmit={saveManual} className="card space-y-4 p-5 xl:col-span-2">
          <div>
            <h2 className="text-base font-semibold text-teal-950">Add manual example</h2>
            <p className="mt-1 text-xs text-slate-500">Paste an ad you want to learn from.</p>
          </div>
          <div>
            <label className="label">Headline</label>
            <input
              className="input"
              placeholder="Headline"
              value={manual.headline}
              onChange={(e) => setManual((m) => ({ ...m, headline: e.target.value }))}
              required
            />
          </div>
          <div>
            <label className="label">Primary text</label>
            <textarea
              className="input min-h-[96px] resize-y"
              placeholder="Primary text"
              value={manual.primaryText}
              onChange={(e) => setManual((m) => ({ ...m, primaryText: e.target.value }))}
              required
            />
          </div>
          <div>
            <label className="label">Industry</label>
            <select
              className="input"
              value={manual.industry}
              onChange={(e) => setManual((m) => ({ ...m, industry: e.target.value }))}
            >
              {INDUSTRIES.map((i) => (
                <option key={i} value={i}>
                  {i}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className="btn-primary w-full" disabled={busy}>
            Save example
          </button>
        </form>
      </section>

      <section className="card overflow-hidden">
        <div className="space-y-4 border-b border-[var(--line)] p-5">
          <div>
            <h2 className="text-base font-semibold text-teal-950">Your library</h2>
            <p className="mt-1 text-xs text-slate-500">
              Research scores describe creative structure. Verified scores only appear with private Insights data.
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <input
              className="input"
              placeholder="Filter library…"
              value={filters.q}
              onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))}
            />
            <select
              className="input"
              value={filters.industry}
              onChange={(e) => setFilters((f) => ({ ...f, industry: e.target.value }))}
            >
              <option value="">All industries</option>
              {INDUSTRIES.map((i) => (
                <option key={i} value={i}>
                  {i}
                </option>
              ))}
            </select>
            <select
              className="input sm:col-span-2 lg:col-span-1"
              value={filters.sourceType}
              onChange={(e) => setFilters((f) => ({ ...f, sourceType: e.target.value }))}
            >
              <option value="">All sources</option>
              <option value="META_AD_LIBRARY">Meta Ad Library</option>
              <option value="MANUAL">Manual</option>
              <option value="META_INSIGHTS">Meta Insights</option>
            </select>
          </div>
        </div>

        <div className="p-5">
          {loading ? (
            <p className="text-sm text-slate-500">Loading…</p>
          ) : items.length === 0 ? (
            <EmptyState
              title="No research items yet"
              description="Search the Ad Library or add a manual example."
            />
          ) : (
            <ul className="space-y-3">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="rounded-xl border border-slate-100 bg-white p-4 transition hover:border-teal-200 hover:bg-teal-50/30"
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-left"
                      onClick={() => openDetail(item.id)}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            "inline-flex rounded-md px-2 py-0.5 text-[11px] font-semibold",
                            sourceTone(item.sourceType)
                          )}
                        >
                          {SOURCE_LABELS[item.sourceType] || item.sourceType}
                        </span>
                        {item.industry ? (
                          <span className="text-[11px] text-slate-400">{item.industry}</span>
                        ) : null}
                      </div>
                      <p className="mt-2 text-sm font-semibold text-slate-900 line-clamp-2">
                        {item.headline || "Untitled"}
                      </p>
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">
                        {item.primaryText}
                      </p>
                      <p className="mt-2 text-[11px] text-slate-400">
                        {item.advertiser || "Unknown advertiser"}
                      </p>
                    </button>

                    <div className="flex shrink-0 flex-col gap-3 sm:flex-row sm:items-center lg:flex-col lg:items-end">
                      <div className="flex gap-4 text-center sm:gap-5">
                        <div>
                          <p className="text-[10px] uppercase tracking-wide text-slate-400">Research</p>
                          <p className="text-sm font-semibold text-slate-800">
                            {item.researchScore ?? "—"}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase tracking-wide text-slate-400">Verified</p>
                          <p
                            className={cn(
                              "text-sm font-semibold",
                              item.verifiedWinnerBadge ? "text-teal-700" : "text-slate-400"
                            )}
                          >
                            {item.verifiedWinnerBadge
                              ? item.verifiedScore
                              : item.verifiedScore != null
                                ? item.verifiedScore
                                : "n/a"}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          className="btn-secondary px-2.5 py-1.5 text-xs"
                          disabled={busy}
                          onClick={() => openDetail(item.id)}
                        >
                          View
                        </button>
                        <button
                          type="button"
                          className="btn-secondary px-2.5 py-1.5 text-xs"
                          disabled={busy}
                          onClick={() => patchItem(item.id, "extract")}
                        >
                          Extract
                        </button>
                        <button
                          type="button"
                          className="btn-secondary px-2.5 py-1.5 text-xs"
                          disabled={busy}
                          onClick={() => patchItem(item.id, "review")}
                        >
                          Review
                        </button>
                        <button
                          type="button"
                          className="btn-ghost px-2.5 py-1.5 text-xs text-slate-500"
                          disabled={busy}
                          onClick={() => patchItem(item.id, "archive")}
                        >
                          Archive
                        </button>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {selected ? (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/40"
          onClick={() => setSelected(null)}
        >
          <aside
            className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-5">
              <div className="min-w-0">
                <h3 className="font-semibold leading-snug text-slate-900">{selected.headline}</h3>
                <p className="mt-1 text-xs text-slate-500">
                  {SOURCE_LABELS[selected.sourceType] || selected.sourceType} ·{" "}
                  {selected.evidenceType.replace(/_/g, " ")}
                </p>
              </div>
              <button
                type="button"
                className="btn-secondary shrink-0 text-xs"
                onClick={() => setSelected(null)}
              >
                Close
              </button>
            </div>
            <div className="space-y-4 overflow-y-auto p-5">
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                {selected.primaryText}
              </p>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-xs text-slate-400">Research score</p>
                  <p className="mt-1 text-lg font-semibold text-slate-900">
                    {selected.researchScore ?? "—"}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-xs text-slate-400">Verified score</p>
                  <p className="mt-1 text-lg font-semibold text-slate-900">
                    {selected.verifiedWinnerBadge
                      ? selected.verifiedScore
                      : selected.verifiedScore ?? "Not verified"}
                  </p>
                </div>
              </div>
              {selected.variables ? (
                <div>
                  <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                    Extracted variables
                  </h4>
                  <dl className="space-y-2 text-sm">
                    {Object.entries(selected.variables)
                      .filter(
                        ([k, v]) => v != null && k !== "fieldEvidence" && k !== "complianceFlags"
                      )
                      .map(([k, v]) => (
                        <div
                          key={k}
                          className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-3 border-b border-slate-50 pb-2"
                        >
                          <dt className="text-slate-400">{k}</dt>
                          <dd className="break-words text-slate-800">{String(v)}</dd>
                        </div>
                      ))}
                  </dl>
                </div>
              ) : null}
              <p className="text-xs leading-relaxed text-slate-400">
                Public Ad Library items never receive a “verified winner” badge. Verified scores require
                private Meta Insights meeting volume thresholds.
              </p>
            </div>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
