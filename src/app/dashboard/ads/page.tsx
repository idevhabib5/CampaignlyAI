"use client";

import { FormEvent, ReactNode, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Check, CheckCheck, ChevronLeft, ChevronRight, Copy, FileText, Layers, Loader2, Pencil, Plus, Search, ShieldCheck, SlidersHorizontal, Sparkles, Trash2, Video, X } from "lucide-react";
import { INDUSTRIES } from "@/lib/utils";
import { generateBriefSchema } from "@/lib/services/ads/validation";
import styles from "./ads.module.css";

type Creative = {
  id: string; headline: string; primaryText: string; description: string | null; cta: string;
  complianceScore: number; complianceNotes: string | null; complianceStatus?: string | null;
  status: string; strategyName?: string | null; marketingAngle?: string | null;
  creativeConcept?: string | null; visualDirection?: string | null; createdAt: string;
};
type Strategy = { name: string; angle: string; hookType: string; rationale: string; fromResearchIds: string[] };
type ResearchHit = { id: string; researchItemId?: string; why: string; evidenceType: string; headline: string | null; researchScore: number | null; verifiedScore: number | null; variables?: Record<string, unknown> | null };
type Template = { slug: string; name: string; industry: string; angles: string[]; hookCategories: string[] };
type EditDraft = Pick<Creative, "id" | "headline" | "primaryText" | "cta"> & { description: string };
const initialBrief = { objective: "LEAD_GENERATION", industry: "Fitness", location: "", language: "en", usp: "", landingUrl: "", ageMin: 25, ageMax: 45, gender: "all", templateId: "fitness-lead-gen", variationCount: 3, creativity: 0.6, primaryTextLength: "medium" as "short" | "medium" | "long" };
type Brief = typeof initialBrief;
type Library = { creatives: Creative[]; total: number; aiMode: string };
async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, headers: { "Content-Type": "application/json", ...init?.headers } });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(response.status === 401 ? "Your session expired. Sign in again to continue." : data?.error || "Could not complete the request. Please try again.");
  if (!data) throw new Error("The server returned an unreadable response. Please try again.");
  return data as T;
}
const errorText = (error: unknown) => error instanceof Error ? error.message : "Something went wrong. Please try again.";
const humanize = (text: string) => text.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ");
function CheckBadge({ creative }: { creative: Creative }) {
  const status = creative.complianceStatus;
  return <span className={`${styles.badge} ${status === "pass" ? styles.passed : status === "warn" ? styles.warning : status === "fail" ? styles.failed : styles.neutral}`}>
    <ShieldCheck size={13} aria-hidden="true" />{status === "pass" ? "Internal check passed" : status === "warn" ? "Review needed" : status === "fail" ? "Issues found" : "Not checked"}
  </span>;
}
function Modal({ title, children, onClose, wide = false, locked = false }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean; locked?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { const node = dialog.current; node?.showModal(); return () => node?.close(); }, []);
  return <dialog ref={dialog} className={`${styles.modal} ${wide ? styles.wideModal : ""}`} aria-label={title} onCancel={e => { e.preventDefault(); if (!locked) onClose(); }}>
    <div className={styles.modalHeader}><h2>{title}</h2><button type="button" className={styles.iconButton} aria-label={`Close ${title}`} onClick={onClose} disabled={locked}><X size={20} /></button></div>{children}
  </dialog>;
}
export default function AdsPage() {
  const [brief, setBrief] = useState(initialBrief);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [setupLoading, setSetupLoading] = useState(true);
  const [setupError, setSetupError] = useState("");
  const [aiMode, setAiMode] = useState("unknown");
  const [view, setView] = useState<"create" | "library">("create");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [library, setLibrary] = useState<Creative[]>([]);
  const [total, setTotal] = useState(0);
  const [libraryLoading, setLibraryLoading] = useState(true);
  const [libraryError, setLibraryError] = useState("");
  const [revision, setRevision] = useState(0);
  const [ready, setReady] = useState(false);
  const [mediaId, setMediaId] = useState("");
  const [results, setResults] = useState<Creative[]>([]);
  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [selectedStrategies, setSelectedStrategies] = useState<string[]>([]);
  const [research, setResearch] = useState<ResearchHit[]>([]);
  const [suggesting, setSuggesting] = useState(false);
  const [offerError, setOfferError] = useState("");
  const [generating, setGenerating] = useState(false);
  const [generationError, setGenerationError] = useState("");
  const [researchError, setResearchError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const actionLock = useRef(false);
  const generationLock = useRef(false);
  const researchLock = useRef(false);
  const [compared, setCompared] = useState<Creative[]>([]);
  const [showCompare, setShowCompare] = useState(false);
  const [edit, setEdit] = useState<EditDraft | null>(null);
  const [editOriginal, setEditOriginal] = useState("");
  const [editError, setEditError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<Creative | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [detail, setDetail] = useState<Creative | null>(null);
  const briefRef = useRef<HTMLFormElement>(null);
  const resultsRef = useRef<HTMLHeadingElement>(null);
  const dirty = edit !== null && JSON.stringify(edit) !== editOriginal;

  const loadSetup = useCallback(async () => {
    setSetupLoading(true); setSetupError("");
    try { const data = await request<{ templates: Template[] }>("/api/ads/templates"); setTemplates(data.templates); }
    catch (error) { setSetupError(errorText(error)); }
    finally { setSetupLoading(false); }
  }, []);
  useEffect(() => {
    const readUrl = () => {
      const params = new URLSearchParams(window.location.search);
      setView(params.get("view") === "library" ? "library" : "create");
      setQuery((params.get("q") || "").slice(0, 200));
      setFilter(["pass", "warn", "fail", "unchecked"].includes(params.get("status") || "") ? params.get("status")! : "all");
      const n = Number(params.get("page")); setPage(Number.isInteger(n) && n > 0 && n <= 100000 ? n : 1);
      setMediaId(params.get("mediaAssetId") || "");
    };
    readUrl(); setReady(true); void loadSetup();
    window.addEventListener("popstate", readUrl);
    return () => window.removeEventListener("popstate", readUrl);
  }, [loadSetup]);
  useEffect(() => {
    if (!ready) return;
    const url = new URL(window.location.href);
    for (const [key, value] of Object.entries({ view: view === "library" ? "library" : "", q: query, status: filter === "all" ? "" : filter, page: page > 1 ? String(page) : "" })) {
      if (value) url.searchParams.set(key, value); else url.searchParams.delete(key);
    }
    window.history.replaceState(window.history.state, "", url);
  }, [view, query, filter, page, ready]);
  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    setLibraryLoading(true); setLibraryError("");
    const timer = setTimeout(() => {
      request<Library>(`/api/ads?${new URLSearchParams({ page: String(page), q: query, status: filter })}`, { signal: controller.signal })
        .then(data => {
          if (controller.signal.aborted) return;
          const max = Math.max(1, Math.ceil(data.total / 12));
          if (page > max) { setPage(max); return; }
          setLibrary(data.creatives); setTotal(data.total); setAiMode(data.aiMode);
        }).catch(error => { if (!controller.signal.aborted) setLibraryError(errorText(error)); })
        .finally(() => { if (!controller.signal.aborted) setLibraryLoading(false); });
    }, query ? 250 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [ready, query, filter, page, revision]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function updateBrief<K extends keyof Brief>(key: K, value: Brief[K]) {
    setBrief(previous => {
      const next = { ...previous, [key]: value };
      if (key === "industry") next.templateId = templates.find(t => t.industry === value)?.slug || "";
      if (key === "templateId") next.industry = templates.find(t => t.slug === value)?.industry || next.industry;
      return next;
    });
    setFieldErrors({});
    if (["industry", "templateId", "objective", "usp", "location", "language"].includes(key)) { setStrategies([]); setSelectedStrategies([]); setResearch([]); setResearchError(""); }
  }
  function validateBrief() {
    const parsed = generateBriefSchema.safeParse(brief);
    if (parsed.success) { setFieldErrors({}); return true; }
    const errors: Record<string, string> = {};
    parsed.error.issues.forEach(issue => { errors[String(issue.path[0])] = issue.message; });
    setFieldErrors(errors);
    (briefRef.current?.elements.namedItem(String(parsed.error.issues[0].path[0])) as HTMLElement | null)?.focus();
    return false;
  }
  async function suggest() {
    if (researchLock.current || !validateBrief()) return;
    researchLock.current = true; setSuggesting(true); setResearchError("");
    try {
      const data = await request<{ results: ResearchHit[] }>("/api/ads/knowledge", { method: "POST", body: JSON.stringify({ action: "retrieve", query: [brief.industry, brief.objective, brief.usp, brief.location].filter(Boolean).join(" | "), industry: brief.industry, objective: brief.objective, location: brief.location || undefined, topK: 5 }) });
      const hits = data.results.map(hit => ({ ...hit, id: hit.researchItemId || hit.id }));
      const template = templates.find(t => t.slug === brief.templateId);
      const angles = template?.angles.length ? template.angles : ["Benefit-led", "Offer-first", "Social proof"];
      const hooks = template?.hookCategories.length ? template.hookCategories : ["curiosity", "urgency", "social_proof"];
      const next = angles.slice(0, 3).map((angle, i) => ({ name: `${angle} · ${humanize(hooks[i % hooks.length])}`, angle, hookType: hooks[i % hooks.length], rationale: hits[i]?.why || `A suggested approach for ${brief.industry.toLowerCase()}.`, fromResearchIds: hits[i] ? [hits[i].id] : [] }));
      setResearch(hits); setStrategies(next); setSelectedStrategies(next.map(s => s.name));
      setNotice("Strategies are ready. Choose the approaches you want to explore.");
    } catch (error) { setResearchError(errorText(error)); }
    finally { researchLock.current = false; setSuggesting(false); }
  }
  async function generate(event: FormEvent) {
    event.preventDefault(); if (generationLock.current || !validateBrief()) return;
    generationLock.current = true; setGenerating(true); setGenerationError(""); setNotice("");
    try {
      const data = await request<{ creatives: Creative[]; strategies: Strategy[]; researchContext?: { retrieved: ResearchHit[] }; failedCount?: number; aiMode: string }>("/api/ads/generate", { method: "POST", body: JSON.stringify({ ...brief, strategies: selectedStrategies.length ? selectedStrategies : undefined, save: true }) });
      if (!data.creatives?.length) throw new Error("No saved variations were returned. Check the library before trying again.");
      setResults(data.creatives); setStrategies(data.strategies || []); setSelectedStrategies((data.strategies || []).map(s => s.name)); setResearch(data.researchContext?.retrieved || []);
      setAiMode(data.aiMode); setRevision(n => n + 1); setNotice(`${data.creatives.length} saved to your library.${data.failedCount ? " Some variations could not be generated. Your successful results are saved." : ""}`); resultsRef.current?.focus();
    } catch (error) { setGenerationError(errorText(error)); }
    finally { generationLock.current = false; setGenerating(false); }
  }
  function openEditor(creative: Creative) {
    const draft = { id: creative.id, headline: creative.headline, primaryText: creative.primaryText, description: creative.description || "", cta: creative.cta };
    setDetail(null); setEdit(draft); setEditOriginal(JSON.stringify(draft)); setEditError("");
  }
  function closeEditor() { if (!dirty || window.confirm("Discard your unsaved edits?")) setEdit(null); }
  async function saveEdit(event: FormEvent) {
    event.preventDefault(); if (!edit || actionLock.current) return;
    actionLock.current = true; setBusy(edit.id); setEditError("");
    try {
      const data = await request<{ creative: Creative }>("/api/ads/variations", { method: "PATCH", body: JSON.stringify(edit) });
      const replace = (items: Creative[]) => items.map(c => c.id === data.creative.id ? data.creative : c);
      setResults(replace); setLibrary(replace); setCompared(replace); setEdit(null); setNotice("Changes saved. Internal checks have been rerun."); setRevision(n => n + 1);
    } catch (error) { setEditError(errorText(error)); }
    finally { actionLock.current = false; setBusy(null); }
  }
  async function copy(creative: Creative) {
    setActionError("");
    try { await navigator.clipboard.writeText(`${creative.headline}\n\n${creative.primaryText}\n\n${creative.description || ""}\nCTA: ${creative.cta}`); setNotice(`Copied “${creative.headline}”.`); }
    catch { setActionError("Copy failed. Open the full copy to select and copy the text manually."); }
  }
  function compare(creative: Creative) {
    if (compared.some(c => c.id === creative.id)) setCompared(items => items.filter(c => c.id !== creative.id));
    else if (compared.length < 5) setCompared(items => [...items, creative]);
    else setNotice("You can compare up to 5 ads. Remove one to add another.");
  }
  async function createDraft(creative: Creative) {
    if (actionLock.current) return;
    actionLock.current = true; setBusy(creative.id); setActionError("");
    try {
      const storageKey = `ads:draft:${creative.id}:${mediaId}`;
      let requestId = sessionStorage.getItem(storageKey);
      if (!requestId) { requestId = crypto.randomUUID(); sessionStorage.setItem(storageKey, requestId); }
      const data = await request<{ campaign: { id: string } }>("/api/ads/variations", { method: "POST", body: JSON.stringify({ action: "send_to_campaign_draft", creativeId: creative.id, mediaAssetId: mediaId || undefined, requestId }) });
      window.location.assign(`/dashboard/campaigns?campaignId=${encodeURIComponent(data.campaign.id)}`);
    } catch (error) { setActionError(errorText(error)); actionLock.current = false; setBusy(null); }
  }
  async function deleteCreative() {
    if (!deleteTarget || actionLock.current) return;
    actionLock.current = true; setBusy(deleteTarget.id); setDeleteError("");
    try {
      await request(`/api/ads?id=${encodeURIComponent(deleteTarget.id)}`, { method: "DELETE" });
      const remove = (items: Creative[]) => items.filter(c => c.id !== deleteTarget.id);
      setResults(remove); setLibrary(remove); setCompared(remove); setDeleteTarget(null); setRevision(n => n + 1); setNotice("Advertisement deleted.");
    } catch (error) { setDeleteError(errorText(error)); }
    finally { actionLock.current = false; setBusy(null); }
  }
  const field = (name: keyof Brief, label: string, control: ReactNode, hint?: string) => <div className={styles.field}><label htmlFor={`brief-${name}`}>{label}</label>{control}{hint && <p className={styles.hint}>{hint}</p>}{fieldErrors[name] && <p id={`error-${name}`} className={styles.fieldError}>{fieldErrors[name]}</p>}</div>;
  const suggestOffer = async () => {
    setSuggesting(true); setOfferError("");
    try {
      const data = await request<{suggestion:string;aiMode:string}>("/api/ads/suggest-offer", {method:"POST", body:JSON.stringify({objective:brief.objective,industry:brief.industry,currentOffer:brief.usp})});
      updateBrief("usp", data.suggestion);
      if (data.aiMode === "demo") setOfferError("Demo suggestion based on your business profile. Connect an AI provider for live AI writing.");
    } catch (error) { setOfferError(errorText(error)); }
    finally { setSuggesting(false); }
  };
  const attrs = (name: keyof Brief) => ({ id: `brief-${name}`, name, "aria-invalid": Boolean(fieldErrors[name]), "aria-describedby": fieldErrors[name] ? `error-${name}` : undefined });
  const textInput = (name: "location" | "usp" | "landingUrl", type = "text", placeholder = "") => <input {...attrs(name)} type={type} autoComplete="off" value={brief[name]} onChange={e => updateBrief(name, e.target.value)} placeholder={placeholder} maxLength={name === "usp" ? 2000 : name === "landingUrl" ? 2048 : 200} />;
  const activeTemplates = templates.filter(t => t.industry === brief.industry);
  const selectedCount = compared.length;
  const maxPage = Math.max(1, Math.ceil(total / 12));
  function actions(creative: Creative, full = false) {
    const selected = compared.some(c => c.id === creative.id);
    return <div className={styles.cardActions}><div className={styles.secondaryActions}>
      <button type="button" onClick={() => openEditor(creative)} disabled={busy !== null}><Pencil size={15} aria-hidden="true" />Edit</button>
      <button type="button" onClick={() => void copy(creative)}><Copy size={15} aria-hidden="true" />Copy</button>
      <button type="button" aria-pressed={selected} onClick={() => compare(creative)} className={selected ? styles.selectedAction : ""}><CheckCheck size={15} aria-hidden="true" />{selected ? "Selected" : "Compare"}</button>
      {full && <button type="button" className={styles.deleteAction} onClick={() => { setDeleteError(""); setDeleteTarget(creative); }} disabled={busy !== null} aria-label={`Delete ${creative.headline}`}><Trash2 size={15} aria-hidden="true" /></button>}
    </div><button type="button" className={styles.primary} disabled={busy !== null} onClick={() => void createDraft(creative)}>{busy === creative.id ? <Loader2 className={styles.spin} size={16} aria-hidden="true" /> : <ArrowRight size={16} aria-hidden="true" />}{busy === creative.id ? "Opening draft…" : "Create campaign draft"}</button></div>;
  }
  return <div className={styles.workspace}>
    <header className={styles.header}>
      <div><div className={styles.eyebrow}><span className={styles.brandMark}><Sparkles size={15} aria-hidden="true" /></span>CREATIVE WORKSPACE</div><h1>Create ad copy</h1><p>Turn your offer into clear, compelling ads. Refine the copy, then build your campaign.</p></div>
      <div className={styles.headerTools}><span className={`${styles.mode} ${aiMode === "live" ? styles.live : ""}`}><span />{aiMode === "live" ? "AI connected" : aiMode === "unknown" ? "Checking AI status…" : "Demo mode"}</span><Link href="/dashboard/draft-ads">Draft Ads</Link><Link href="/dashboard/ads/research"><BookOpen size={16} aria-hidden="true" />Research library</Link><Link href="/dashboard/media/storyboards"><Video size={16} aria-hidden="true" />Plan a video ad</Link></div>
    </header>
    {mediaId && <div className={styles.mediaNotice} role="status"><Video size={18} aria-hidden="true" /><span>Your selected media will be included in the campaign draft.</span></div>}
    {aiMode === "mock_or_unconfigured" && <p className={styles.demoNotice}>Demo generation is active. Review sample copy carefully before using it in a campaign.</p>}
    <nav className={styles.tabs} aria-label="Ad workspace"><button type="button" onClick={() => setView("create")} aria-current={view === "create" ? "page" : undefined}><Sparkles size={17} aria-hidden="true" />Create ads</button><button type="button" onClick={() => setView("library")} aria-current={view === "library" ? "page" : undefined}><Layers size={17} aria-hidden="true" />Saved library</button><span>BRIEF → COPY → CAMPAIGN</span></nav>
    <div aria-live="polite" aria-atomic="true">{notice && <div className={styles.notice}><Check size={17} aria-hidden="true" /><span>{notice}</span><button type="button" aria-label="Dismiss notification" onClick={() => setNotice("")}><X size={16} /></button></div>}</div>
    {actionError && <div role="alert" className={styles.error}>{actionError}</div>}
    {view === "create" ? <div className={styles.creationGrid}>
      <form ref={briefRef} onSubmit={generate} className={styles.brief} noValidate>
        <div className={styles.panelHeading}><span className={styles.step}>01</span><div><h2>Your campaign brief</h2><p>Give your ads a clear starting point.</p></div></div>
        {setupError && <div role="alert" className={styles.error}>{setupError}<button type="button" onClick={() => void loadSetup()}>Retry setup</button></div>}
        <fieldset disabled={generating || suggesting || setupLoading || Boolean(setupError)}><legend>Business & offer</legend>
          <div className={styles.twoFields}>
            {field("industry", "Industry", <select {...attrs("industry")} value={brief.industry} onChange={e => updateBrief("industry", e.target.value)}>{INDUSTRIES.map(i => <option key={i}>{i}</option>)}</select>)}
            {field("objective", "Campaign goal", <select {...attrs("objective")} value={brief.objective} onChange={e => updateBrief("objective", e.target.value)}><option value="LEAD_GENERATION">Get leads</option><option value="TRAFFIC">Drive traffic</option><option value="AWARENESS">Build awareness</option><option value="SALES">Increase sales</option></select>)}
          </div>
          {field("templateId", "Creative template", <select {...attrs("templateId")} value={brief.templateId} onChange={e => updateBrief("templateId", e.target.value)}><option value="">Automatic selection</option>{activeTemplates.map(t => <option key={t.slug} value={t.slug}>{t.name}</option>)}</select>)}
          {field("usp", "What makes your offer different?", <><textarea {...attrs("usp")} rows={3} maxLength={2000} value={brief.usp} onChange={e => updateBrief("usp", e.target.value)} placeholder="e.g. A free first class, expert coaches, and flexible hours…" /><button type="button" className={styles.secondary} onClick={() => void suggestOffer()} disabled={suggesting || setupLoading || Boolean(setupError)}>{suggesting ? "Writing suggestion…" : brief.usp.trim() ? "Rewrite with AI" : "Write with AI"}</button>{offerError && <p role="status" className={styles.hint}>{offerError}</p>}</>, "Uses your business profile and campaign goal. Review and edit the suggestion before generating ads.")}
        </fieldset>
        <fieldset disabled={generating || suggesting}><legend>Audience & destination</legend>
          <div className={styles.twoFields}>{field("location", "Location", textInput("location", "text", "e.g. Sunshine Coast…"))}{field("language", "Language", <select {...attrs("language")} value={brief.language} onChange={e => updateBrief("language", e.target.value)}><option value="en">English</option><option value="es">Spanish</option></select>)}</div>
          <div className={styles.twoFields}>{field("ageMin", "Minimum age", <input {...attrs("ageMin")} type="number" min={18} max={65} value={Number.isNaN(brief.ageMin) ? "" : brief.ageMin} onChange={e => updateBrief("ageMin", e.target.value === "" ? NaN : Number(e.target.value))} />)}{field("ageMax", "Maximum age", <input {...attrs("ageMax")} type="number" min={18} max={65} value={Number.isNaN(brief.ageMax) ? "" : brief.ageMax} onChange={e => updateBrief("ageMax", e.target.value === "" ? NaN : Number(e.target.value))} />)}</div>
          {field("landingUrl", "Destination URL (optional)", textInput("landingUrl", "url", "https://yourbusiness.com/offer"))}
        </fieldset>
        <fieldset disabled={generating || suggesting}><legend><SlidersHorizontal size={15} aria-hidden="true" />Generation settings</legend>
          <div className={styles.twoFields}>{field("variationCount", "Variations", <select {...attrs("variationCount")} value={brief.variationCount} onChange={e => updateBrief("variationCount", Number(e.target.value))}>{[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n} {n === 1 ? "variation" : "variations"}</option>)}</select>)}{field("primaryTextLength", "Copy length", <select {...attrs("primaryTextLength")} value={brief.primaryTextLength} onChange={e => updateBrief("primaryTextLength", e.target.value as Brief["primaryTextLength"])}><option value="short">Short · under 90 words</option><option value="medium">Medium · 100–140 words</option><option value="long">Long · up to 180 words</option></select>)}</div>
          {field("creativity", `Creativity · ${brief.creativity <= 0.3 ? "Conservative" : brief.creativity >= 0.7 ? "Exploratory" : "Balanced"}`, <><input {...attrs("creativity")} type="range" min={0} max={1} step={0.1} value={brief.creativity} onChange={e => updateBrief("creativity", Number(e.target.value))} aria-valuetext={brief.creativity <= 0.3 ? "Conservative" : brief.creativity >= 0.7 ? "Exploratory" : "Balanced"} /><div className={styles.rangeLabels}><span>Conservative</span><span>Exploratory</span></div></>)}
        </fieldset>
        {generationError && <div role="alert" className={styles.error}>{generationError}</div>}
        <div className={styles.generateFooter}><button className={styles.primary} disabled={generating || suggesting || setupLoading || Boolean(setupError)}>{generating ? <Loader2 className={styles.spin} size={18} aria-hidden="true" /> : <Sparkles size={18} aria-hidden="true" />}{generating ? "Creating your variations…" : `Generate ${brief.variationCount} ${brief.variationCount === 1 ? "variation" : "variations"}`}</button><p>Variations are saved to your library automatically.</p></div>
      </form>
      <div className={styles.outputColumn}>
        <section className={styles.strategyPanel} aria-labelledby="strategy-heading"><div className={styles.sectionHeading}><div><div className={styles.eyebrow}>FIND YOUR ANGLE</div><h2 id="strategy-heading">Strategy recommendations</h2></div><button type="button" className={styles.secondary} onClick={() => void suggest()} disabled={suggesting || generating || setupLoading || Boolean(setupError)}>{suggesting ? <Loader2 size={15} className={styles.spin} aria-hidden="true" /> : <Sparkles size={15} aria-hidden="true" />}{suggesting ? "Finding strategies…" : strategies.length ? "Refresh strategies" : "Suggest strategies"}</button></div>
          <p className={styles.supporting}>Explore research-informed approaches, or generate directly from your brief.</p>
          {researchError && <div role="alert" className={styles.error}>{researchError}</div>}
          {strategies.length > 0 && <><div className={styles.strategyGrid}>{strategies.map(strategy => {
            const selected = selectedStrategies.includes(strategy.name);
            return <button type="button" key={strategy.name} className={`${styles.strategyCard} ${selected ? styles.strategySelected : ""}`} aria-pressed={selected} disabled={generating || suggesting} onClick={() => setSelectedStrategies(items => selected ? items.filter(s => s !== strategy.name) : [...items, strategy.name])}><span className={styles.strategyTop}><span className={styles.checkBox}>{selected && <Check size={13} aria-hidden="true" />}</span><span>{humanize(strategy.hookType)}</span></span><strong>{strategy.angle}</strong><span>{strategy.rationale}</span></button>;
          })}</div><p className={styles.hint}>{selectedStrategies.length ? `${selectedStrategies.length} selected. Variations will explore these approaches.` : "Automatic strategy selection is active."}</p></>}
          {research.length > 0 && <details className={styles.research}><summary><BookOpen size={15} aria-hidden="true" />Why these strategies? · {research.length} references</summary><p>Research scores describe creative observations, not proven campaign performance.</p><ul>{research.map((hit, i) => <li key={hit.id || i}><strong>{hit.headline || "Research example"}</strong><p>{hit.why}</p><span>{humanize(hit.evidenceType)}{hit.researchScore != null && ` · Research score ${hit.researchScore}/100`}{hit.verifiedScore != null && ` · Verified score ${hit.verifiedScore}/100`}</span>{hit.variables && <details><summary>Creative insights</summary><dl>{Object.entries(hit.variables).filter(([, v]) => v != null && typeof v !== "object").slice(0, 10).map(([key, value]) => <div key={key}><dt>{humanize(key)}</dt><dd>{String(value)}</dd></div>)}</dl></details>}</li>)}</ul></details>}
        </section>
        <section aria-labelledby="results-heading" aria-busy={generating} className={styles.resultsSection}><div className={styles.sectionHeading}><div className={styles.headingWithStep}><span className={styles.step}>02</span><div><h2 ref={resultsRef} tabIndex={-1} id="results-heading">Your ad variations</h2><p>{results.length ? `${results.length} saved ${results.length === 1 ? "variation" : "variations"} · Refine, compare, and choose your next ad.` : "Good copy starts with a clear offer."}</p></div></div>{results.length > 0 && <span className={styles.savedLabel}><Check size={14} aria-hidden="true" />Saved</span>}</div>
          {generating && <div className={styles.progress} role="status"><Loader2 className={styles.spin} size={20} aria-hidden="true" /><div><strong>Creating your variations</strong><p>Researching angles, writing copy, and running internal checks. This can take a minute.</p></div></div>}
          {!results.length && !generating ? <div className={styles.emptyCanvas}><div className={styles.emptyIcon}><FileText size={30} strokeWidth={1.4} aria-hidden="true" /><span><Sparkles size={14} aria-hidden="true" /></span></div><h3>Your next campaign starts here</h3><p>Add your offer to the brief and generate a few approaches. Your copy will appear here, ready to refine.</p><div className={styles.emptySteps}><span><span>1</span>Describe your offer</span><span><span>2</span>Review the copy</span><span><span>3</span>Create a draft</span></div></div> : <div className={styles.resultGrid}>{results.map((creative, index) => <article className={styles.adCard} key={creative.id}><div className={styles.cardTop}><span>VARIATION {String(index + 1).padStart(2, "0")}</span><CheckBadge creative={creative} /></div><div className={styles.cardBody}><p className={styles.strategyLabel}>{creative.strategyName || "Your campaign approach"}</p><h3>{creative.headline}</h3><p className={styles.copyPreview}>{creative.primaryText}</p><button type="button" className={styles.textButton} onClick={() => setDetail(creative)}>Read full copy <ArrowRight size={13} aria-hidden="true" /></button><div className={styles.ctaLabel}><span>CALL TO ACTION</span><strong>{creative.cta}</strong></div><details className={styles.checkDetails}><summary>Internal check details</summary><p>{creative.complianceStatus && ["pass", "warn", "fail"].includes(creative.complianceStatus) ? `Internal score: ${creative.complianceScore}/100. ` : ""}{creative.complianceNotes || "This copy has not been checked. Edit and save to run internal checks."}</p>{creative.creativeConcept && <p><strong>Concept:</strong> {creative.creativeConcept}</p>}{creative.visualDirection && <p><strong>Visual direction:</strong> {creative.visualDirection}</p>}</details></div>{actions(creative)}</article>)}</div>}
          <p className={styles.disclaimer}><ShieldCheck size={15} aria-hidden="true" />Bradley Filter is an internal copy check. It does not guarantee Meta approval or campaign performance.</p>
        </section>
      </div>
    </div> : <section className={styles.libraryPanel} aria-labelledby="library-heading"><div className={styles.sectionHeading}><div><h2 id="library-heading">Saved advertisements</h2><p>Find, refine, and reuse your ad copy.</p></div><button type="button" className={styles.primary} onClick={() => setView("create")}><Plus size={16} aria-hidden="true" />Create ads</button></div><div className={styles.libraryFilters}><label className={styles.search}><Search size={17} aria-hidden="true" /><span className={styles.srOnly}>Search saved ads</span><input type="search" value={query} maxLength={200} onChange={e => { setQuery(e.target.value); setPage(1); }} placeholder="Search headlines or copy…" /></label><label className={styles.filterLabel}><span>Internal check</span><select value={filter} onChange={e => { setFilter(e.target.value); setPage(1); }}><option value="all">All statuses</option><option value="pass">Passed</option><option value="warn">Review needed</option><option value="fail">Issues found</option><option value="unchecked">Not checked</option></select></label></div>
      {libraryError ? <div role="alert" className={styles.error}>{libraryError}<button type="button" onClick={() => setRevision(n => n + 1)}>Retry loading ads</button></div> : libraryLoading ? <div role="status" className={styles.loading}><Loader2 className={styles.spin} size={22} aria-hidden="true" />Loading your library…</div> : !library.length ? <div className={styles.emptyLibrary}><Layers size={28} aria-hidden="true" /><h3>{query || filter !== "all" ? "No matching ads" : "Your library is ready for its first ad"}</h3><p>{query || filter !== "all" ? "Try another search or clear your filters." : "Generate variations from your campaign brief. They’ll be saved here automatically."}</p>{query || filter !== "all" ? <button type="button" className={styles.secondary} onClick={() => { setQuery(""); setFilter("all"); setPage(1); }}>Clear filters</button> : <button type="button" className={styles.primary} onClick={() => setView("create")}>Create your first ad</button>}</div> : <><div className={styles.libraryList}>{library.map(creative => <article key={creative.id} className={styles.libraryRow}><div className={styles.libraryCopy}><div><CheckBadge creative={creative} /><time dateTime={creative.createdAt}>{new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(creative.createdAt))}</time></div><button type="button" className={styles.libraryTitle} onClick={() => setDetail(creative)}>{creative.headline}</button><p>{creative.strategyName || creative.primaryText}</p></div>{actions(creative, true)}</article>)}</div><div className={styles.pagination}><p>{new Intl.NumberFormat().format(total)} {total === 1 ? "ad" : "ads"} · Page {page} of {maxPage}</p><div><button type="button" className={styles.secondary} disabled={page <= 1} onClick={() => setPage(n => n - 1)} aria-label="Previous page"><ChevronLeft size={17} /></button><button type="button" className={styles.secondary} disabled={page >= maxPage} onClick={() => setPage(n => n + 1)} aria-label="Next page"><ChevronRight size={17} /></button></div></div></>}
    </section>}
    {selectedCount > 0 && <aside className={styles.compareBar} aria-label="Comparison selection"><div><CheckCheck size={20} aria-hidden="true" /><span><strong>{selectedCount} of 5 selected</strong><small>{selectedCount < 2 ? "Select one more ad to compare" : "Compare copy, strategy, and internal checks"}</small></span></div><div><button type="button" className={styles.secondary} onClick={() => setCompared([])}>Clear</button><button type="button" className={styles.primary} disabled={selectedCount < 2} onClick={() => setShowCompare(true)}>Compare ads <ArrowRight size={15} aria-hidden="true" /></button></div></aside>}
    {edit && <Modal title="Edit advertisement" onClose={closeEditor} locked={busy !== null}><form className={styles.editor} onSubmit={saveEdit}><p>Saving reruns internal checks against the updated copy.</p><label>Headline<input name="headline" required maxLength={200} value={edit.headline} onChange={e => setEdit({ ...edit, headline: e.target.value })} disabled={busy !== null} /></label><label>Primary text<textarea name="primaryText" required rows={9} maxLength={10000} value={edit.primaryText} onChange={e => setEdit({ ...edit, primaryText: e.target.value })} disabled={busy !== null} /></label><label>Description<input name="description" maxLength={1000} value={edit.description} onChange={e => setEdit({ ...edit, description: e.target.value })} disabled={busy !== null} /></label><label>Call to action<input name="cta" required maxLength={100} value={edit.cta} onChange={e => setEdit({ ...edit, cta: e.target.value })} disabled={busy !== null} /></label>{editError && <div role="alert" className={styles.error}>{editError}</div>}<div className={styles.modalFooter}><button type="button" className={styles.secondary} onClick={closeEditor} disabled={busy !== null}>Cancel</button><button className={styles.primary} disabled={busy !== null}>{busy ? "Saving & checking…" : "Save & recheck"}</button></div></form></Modal>}
    {detail && <Modal title="Ad details" onClose={() => setDetail(null)}><div className={styles.detail}><CheckBadge creative={detail} /><p className={styles.strategyLabel}>{detail.strategyName}</p><h3>{detail.headline}</h3><p className={styles.fullCopy}>{detail.primaryText}</p>{detail.description && <p>{detail.description}</p>}<p><strong>Call to action:</strong> {detail.cta}</p><div className={styles.detailCheck}><h4>Internal review</h4><p>{detail.complianceNotes || "Not checked. Edit and save to run internal checks."}</p><p>Internal checks do not guarantee Meta approval.</p></div><div className={styles.modalFooter}><button type="button" className={styles.secondary} onClick={() => void copy(detail)}>Copy text</button><button type="button" className={styles.primary} onClick={() => openEditor(detail)}>Edit advertisement</button></div></div></Modal>}
    {showCompare && <Modal title="Compare advertisements" wide onClose={() => setShowCompare(false)}><div className={styles.comparison}>{compared.map(creative => <article key={creative.id}><div className={styles.sectionHeading}><CheckBadge creative={creative} /><button type="button" className={styles.iconButton} aria-label={`Remove ${creative.headline} from comparison`} onClick={() => compare(creative)}><X size={16} /></button></div><p className={styles.strategyLabel}>{creative.strategyName || "No strategy specified"}</p><h3>{creative.headline}</h3><p className={styles.fullCopy}>{creative.primaryText}</p><dl><dt>Call to action</dt><dd>{creative.cta}</dd><dt>Internal score</dt><dd>{["pass", "warn", "fail"].includes(creative.complianceStatus || "") ? `${creative.complianceScore}/100` : "Not checked"}</dd><dt>Review notes</dt><dd>{creative.complianceNotes || "No assessment available."}</dd></dl></article>)}</div>{!compared.length && <p className={styles.emptyLibrary}>No ads selected. Close this view to choose ads.</p>}<div className={styles.modalFooter}><button type="button" className={styles.secondary} onClick={() => setShowCompare(false)}>Back to workspace</button></div></Modal>}
    {deleteTarget && <Modal title="Delete advertisement?" onClose={() => setDeleteTarget(null)} locked={busy !== null}><div className={styles.detail}><p>“{deleteTarget.headline}” will be permanently removed from your library. This cannot be undone.</p>{deleteError && <div role="alert" className={styles.error}>{deleteError}</div>}<div className={styles.modalFooter}><button type="button" className={styles.secondary} onClick={() => setDeleteTarget(null)} disabled={busy !== null}>Keep advertisement</button><button type="button" className={styles.danger} onClick={() => void deleteCreative()} disabled={busy !== null}>{busy ? "Deleting…" : "Delete advertisement"}</button></div></div></Modal>}
  </div>;
}
