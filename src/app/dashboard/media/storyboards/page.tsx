"use client";
import Link from "next/link";
import { RenderPanel } from "./render-panel";
import { useEffect, useState } from "react";
import { PageHeader } from "@/components/ui";
import type { PlannerContext, Storyboard, VideoBrief, CopyKey } from "@/lib/services/storyboard/schema";

type Asset = { id: string; filename: string; mediaType: string; url: string; thumbnailUrl: string | null; inspectedAt: string | null; processingStatus: string; durationMs: number | null; storageKey?: string | null; businessId?: string | null; width?: number | null; height?: number | null };
type Project = { id: string; name: string; source: string; model: string | null; warning: string | null; revision: number; plan: Storyboard; brief: VideoBrief; context: PlannerContext; staleReason: string | null };
type Summary = Pick<Project, "id" | "name" | "source" | "revision">;
async function api(path: string, method = "GET", body?: unknown) {
  const response = await fetch(path, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await response.json();
  if (!response.ok) throw Error(data.error || "Storyboard request failed.");
  return data;
}
export default function StoryboardsPage() {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [history, setHistory] = useState<Summary[]>([]);
  const [name, setName] = useState("My video ad");
  const [brief, setBrief] = useState<VideoBrief>({ assetIds: [], objective: "LEADS", durationSec: 15, aspectRatio: "9:16", cta: "Learn More", offer: "", offerConfirmed: false, audio: "mute", logoAssetId: null });
  const [project, setProject] = useState<Project | null>(null);
  const [plan, setPlan] = useState<Storyboard | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const eligible = (asset: Asset) => Boolean(asset.inspectedAt && asset.storageKey && asset.businessId && asset.processingStatus === "ready" && asset.width && asset.height && (asset.mediaType === "image" || ((asset.durationMs || 0) >= 1000)));
  const ready = assets.filter(asset => eligible(asset));
  const needsInspection = assets.filter(asset => !eligible(asset) && asset.businessId && asset.mediaType === "image");
  async function inspect(assetId: string) {
    await perform(async () => {
      const result = await api("/api/media", "POST", { action: "inspect", assetId });
      if (!result.asset?.inspectedAt) throw Error("This file could not be inspected. Check that the original is available, then try again.");
      await refresh(); setMessage("Photo inspected. You can now select it for your storyboard.");
    });
  }
  async function refresh() {
    const [media, saved] = await Promise.all([api("/api/media"), api("/api/storyboards")]);
    setAssets(media.assets); setHistory(saved.projects);
  }
  useEffect(() => {
    refresh().catch(error => setError(error.message));
    const id = new URLSearchParams(window.location.search).get("projectId");
    if (id) api(`/api/storyboards?id=${encodeURIComponent(id)}`).then(data => show(data.project)).catch(error => setError(error.message));
  }, []);
  function show(next: Project) { setProject(next); setPlan(next.plan); setDirty(false); }
  async function perform(work: () => Promise<void>) {
    setBusy(true); setError(""); setMessage("");
    try { await work(); } catch (error) { setError(error instanceof Error ? error.message : "Please try again."); }
    finally { setBusy(false); }
  }
  const generate = (useTemplate: boolean) => perform(async () => {
    const result = await api("/api/storyboards", "POST", { name, brief, useTemplate });
    show(result.project); await refresh(); setMessage("Storyboard saved as a draft. Review the source media, timings and copy below.");
  });
  function scene(index: number, change: Partial<Storyboard["scenes"][number]>) {
    setPlan(current => current ? { ...current, scenes: current.scenes.map((scene, i) => i === index ? { ...scene, ...change } : scene) } : current);
    setDirty(true);
  }
  function move(index: number, direction: number) {
    if (!plan) return;
    const scenes = [...plan.scenes];
    [scenes[index], scenes[index + direction]] = [scenes[index + direction], scenes[index]];
    scenes[0] = { ...scenes[0], transition: "cut", transitionMs: 0 };
    setPlan({ ...plan, scenes }); setDirty(true);
  }
  const total = plan ? plan.scenes.reduce<number>((sum, scene) => sum + scene.durationMs, plan.endCard.durationMs) : 0;
  return <div className="space-y-6">
    <PageHeader title="Video storyboards" description="Plan an ad from your business’s media. Review your storyboard and render a finished video." />
    <Link href="/dashboard/media" className="text-sm text-teal-700 underline">Back to media library</Link>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
    {message && <p role="status" className="rounded-lg bg-teal-50 p-3 text-teal-900">{message}</p>}
    <section className="card space-y-4 p-5">
      <h2 className="font-semibold">Create a storyboard</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-sm">Project name<input className="input mt-1" maxLength={80} value={name} disabled={busy} onChange={e => setName(e.target.value)} /></label>
        <label className="text-sm">Objective<select className="input mt-1" disabled={busy} value={brief.objective} onChange={e => setBrief({ ...brief, objective: e.target.value as VideoBrief["objective"] })}>{["AWARENESS", "TRAFFIC", "LEADS", "SALES"].map(value => <option key={value}>{value}</option>)}</select></label>
        <label className="text-sm">Duration<select className="input mt-1" disabled={busy} value={brief.durationSec} onChange={e => setBrief({ ...brief, durationSec: Number(e.target.value) as 15 | 30 })}><option value={15}>15 seconds</option><option value={30}>30 seconds</option></select></label>
        <label className="text-sm">Format<select className="input mt-1" disabled={busy} value={brief.aspectRatio} onChange={e => setBrief({ ...brief, aspectRatio: e.target.value as VideoBrief["aspectRatio"] })}>{["9:16", "1:1", "16:9"].map(value => <option key={value}>{value}</option>)}</select></label>
        <label className="text-sm">Call to action<select className="input mt-1" disabled={busy} value={brief.cta} onChange={e => setBrief({ ...brief, cta: e.target.value as VideoBrief["cta"] })}>{["Learn More", "Shop Now", "Book Now", "Sign Up", "Get Offer", "Contact Us"].map(value => <option key={value}>{value}</option>)}</select></label>
        <label className="text-sm">Audio<select className="input mt-1" disabled={busy} value={brief.audio} onChange={e => setBrief({ ...brief, audio: e.target.value as VideoBrief["audio"] })}><option value="mute">Silent</option><option value="original">Use original clip audio</option></select></label>
      </div>
      <label className="block text-sm">Offer (optional, up to 100 characters)<input className="input mt-1" maxLength={100} disabled={busy} value={brief.offer} onChange={e => setBrief({ ...brief, offer: e.target.value, offerConfirmed: false })} /></label>
      {brief.offer && <label className="flex items-start gap-2 text-sm"><input type="checkbox" disabled={busy} checked={brief.offerConfirmed} onChange={e => setBrief({ ...brief, offerConfirmed: e.target.checked })} />I confirm this offer is accurate and available for this business.</label>}
      <p className="text-sm text-slate-600">Select up to ten inspected files. Scenes may reuse files. Uninspected files can be prepared in the media library.</p>
      {!ready.length ? <p className="text-sm">No eligible media yet. Choose an image linked to this business and inspect it first.</p> : <div className="grid max-h-72 gap-3 overflow-y-auto sm:grid-cols-3 lg:grid-cols-5">{ready.map(asset => <label key={asset.id} className="rounded-lg border p-2 text-xs">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={asset.thumbnailUrl || asset.url} alt="" className="mb-2 aspect-video w-full rounded object-contain" />
        <span className="flex items-start gap-2"><input type="checkbox" disabled={busy || (brief.assetIds.length >= 10 && !brief.assetIds.includes(asset.id))} checked={brief.assetIds.includes(asset.id)} onChange={e => { setError(""); setBrief({ ...brief, assetIds: e.target.checked ? [...brief.assetIds, asset.id] : brief.assetIds.filter(id => id !== asset.id) }); }} /><span className="break-all">{asset.filename}</span></span>
      </label>)}</div>}
      {needsInspection.length > 0 && <details className="rounded-lg bg-amber-50 p-3 text-sm"><summary className="cursor-pointer font-medium text-amber-950">Some business photos need inspection</summary><ul className="mt-2 space-y-2">{needsInspection.map(asset => <li key={asset.id} className="flex flex-wrap items-center justify-between gap-2"><span>{asset.filename} · {asset.processingStatus === "failed" ? "Inspection failed" : "Not ready for a storyboard"}</span><button type="button" className="btn-secondary" disabled={busy || asset.processingStatus === "processing"} onClick={() => void inspect(asset.id)}>{asset.processingStatus === "processing" ? "Inspecting…" : "Inspect photo"}</button></li>)}</ul></details>}
      <label className="block text-sm">End-card logo<select className="input mt-1" disabled={busy} value={brief.logoAssetId || ""} onChange={e => setBrief({ ...brief, logoAssetId: e.target.value || null })}><option value="">Text-only end card</option>{ready.filter(asset => asset.mediaType === "image").map(asset => <option key={asset.id} value={asset.id}>{asset.filename}</option>)}</select></label>
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" disabled={busy || !brief.assetIds.length || !name.trim() || (!!brief.offer && !brief.offerConfirmed)} onClick={() => generate(false)}>{busy ? "Working…" : "Generate storyboard"}</button>
        <button className="btn-secondary" disabled={busy || !brief.assetIds.length || !name.trim() || (!!brief.offer && !brief.offerConfirmed)} onClick={() => generate(true)}>Use template</button>
      </div>
    </section>
    <section className="card space-y-3 p-5">
      <h2 className="font-semibold">Saved storyboards</h2>
      {!history.length ? <p className="text-sm text-slate-500">Your saved drafts will appear here.</p> : <div className="flex flex-wrap gap-2">{history.map(item => <button key={item.id} className="btn-secondary" disabled={busy} onClick={() => perform(async () => { show((await api(`/api/storyboards?id=${encodeURIComponent(item.id)}`)).project); })}>{item.name} · {item.source === "template" ? "Template" : "AI"} · v{item.revision}</button>)}</div>}
    </section>
    {project && plan && <section className="space-y-4">
      <div className="card space-y-2 p-5">
        <h2 className="text-xl font-semibold">{project.name} · {project.source === "template" ? "Template storyboard" : `AI storyboard (${project.source})`}</h2>
        <p className="text-sm text-slate-600">{project.warning}</p>
        {project.staleReason && <p role="alert" className="text-amber-800">{project.staleReason}</p>}
        <p className={total === plan.durationMs ? "text-sm" : "text-sm text-red-700"}>{total / 1000}s planned / {plan.durationMs / 1000}s requested · {plan.aspectRatio} · {dirty ? "Unsaved edits" : `Saved revision ${project.revision}`}</p>
        <p className="text-xs text-slate-500">Text comes from your saved business facts and confirmed offer. Verify those claims before advertising. This is an internal validation, not Meta approval.</p>
      </div>
      {plan.scenes.map((item, index) => {
        const asset = assets.find(asset => asset.id === item.assetId);
        return <article key={index} className="card space-y-3 p-4">
          <div className="flex items-center justify-between"><h3 className="font-semibold">Scene {index + 1} · {item.durationMs / 1000}s</h3><div className="flex gap-2"><button className="btn-secondary" disabled={busy || index === 0 || !!project.staleReason} onClick={() => move(index, -1)}>Move up</button><button className="btn-secondary" disabled={busy || index === plan.scenes.length - 1 || !!project.staleReason} onClick={() => move(index, 1)}>Move down</button></div></div>
          <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
            <div>{asset?.mediaType === "video" ? <video src={asset.url} poster={asset.thumbnailUrl || undefined} controls preload="none" className="aspect-video w-full rounded" /> : asset ?
              // eslint-disable-next-line @next/next/no-img-element
              <img src={asset.thumbnailUrl || asset.url} alt={asset.filename} className="aspect-video w-full rounded object-contain" /> : <p>Source unavailable</p>}<p className="mt-1 text-xs text-slate-500">Source preview</p></div>
            <fieldset disabled={busy || !!project.staleReason} className="grid gap-3 sm:grid-cols-3">
              <label className="text-sm">File<select className="input" value={item.assetId} onChange={e => { const selected = assets.find(asset => asset.id === e.target.value)!; scene(index, { assetId: selected.id, clip: selected.mediaType === "video" ? { startMs: 0, endMs: item.durationMs } : null, motion: "none", audio: { mode: "mute", volume: 0 } }); }}>{project.brief.assetIds.map(id => <option key={id} value={id}>{assets.find(asset => asset.id === id)?.filename || "Unavailable"}</option>)}</select></label>
              <label className="text-sm">Duration (s)<input type="number" min={1} max={10} step={0.1} className="input" value={item.durationMs / 1000} onChange={e => { const durationMs = Math.round(Number(e.target.value) * 1000); scene(index, { durationMs, clip: item.clip ? { startMs: item.clip.startMs, endMs: item.clip.startMs + durationMs } : null, overlays: item.overlays.map(overlay => ({ ...overlay, endMs: Math.min(overlay.endMs, durationMs) })) }); }} /></label>
              {item.clip && <label className="text-sm">Clip start (s)<input type="number" min={0} step={0.1} className="input" value={item.clip.startMs / 1000} onChange={e => { const startMs = Math.round(Number(e.target.value) * 1000); scene(index, { clip: { startMs, endMs: startMs + item.durationMs } }); }} /></label>}
              <label className="text-sm">Framing<select className="input" value={item.framing.fit} onChange={e => scene(index, { framing: { ...item.framing, fit: e.target.value as "contain" | "cover" } })}><option value="contain">Fit whole image</option><option value="cover">Fill frame / crop</option></select></label>
              <label className="text-sm">Crop anchor<select className="input" value={item.framing.anchor} onChange={e => scene(index, { framing: { ...item.framing, anchor: e.target.value as typeof item.framing.anchor } })}>{["center", "top", "bottom", "left", "right"].map(value => <option key={value}>{value}</option>)}</select></label>
              <label className="text-sm">Transition<select className="input" disabled={index === 0} value={item.transition} onChange={e => scene(index, { transition: e.target.value as "cut" | "fade", transitionMs: e.target.value === "fade" ? 300 : 0 })}><option value="cut">Cut</option><option value="fade">Fade (0.3s)</option></select></label>
              <label className="text-sm">Motion<select className="input" disabled={asset?.mediaType === "video"} value={item.motion} onChange={e => scene(index, { motion: e.target.value as "none" | "slow_zoom" })}><option value="none">None</option><option value="slow_zoom">Slow zoom</option></select></label>
              <label className="text-sm">Audio<select className="input" value={item.audio.mode} onChange={e => scene(index, { audio: e.target.value === "mute" ? { mode: "mute", volume: 0 } : { mode: "original", volume: 0.8 } })}><option value="mute">Mute</option>{project.brief.audio === "original" && project.context.assets.find(asset => asset.id === item.assetId)?.hasAudio && <option value="original">Original (80%)</option>}</select></label>
            </fieldset>
          </div>
          <fieldset disabled={busy || !!project.staleReason} className="space-y-2">{item.overlays.map((overlay, overlayIndex) => <div key={overlayIndex} className="grid gap-2 sm:grid-cols-[1fr_100px_100px]">
            <label className="text-xs">On-screen copy<select className="input text-sm" value={overlay.source} onChange={e => { const source = e.target.value as CopyKey; scene(index, { overlays: item.overlays.map((old, i) => i === overlayIndex ? { ...old, source, text: project.context.copy[source]! } : old) }); }}>{Object.entries(project.context.copy).map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select></label>
            {(["startMs", "endMs"] as const).map(key => <label key={key} className="text-xs">{key === "startMs" ? "Text starts (s)" : "Text ends (s)"}<input type="number" min={0} step={0.1} className="input" value={overlay[key] / 1000} onChange={e => scene(index, { overlays: item.overlays.map((old, i) => i === overlayIndex ? { ...old, [key]: Math.round(Number(e.target.value) * 1000) } : old) })} /></label>)}
          </div>)}</fieldset>
        </article>;
      })}
      <div className="card p-5 text-center" style={{ borderColor: project.context.brand.primary }}><p className="text-xs text-slate-500">Final 3-second end card</p><p className="mt-2 text-xl font-semibold">{plan.endCard.businessName}</p><p className="mt-1">{plan.endCard.cta}</p><p className="mt-2 text-xs text-slate-500">{plan.endCard.logoAssetId ? "Selected business logo included" : "Text-only end card"}</p></div>
      <div className="flex gap-2">
        <button className="btn-primary" disabled={busy || !dirty || !!project.staleReason} onClick={() => perform(async () => { show((await api("/api/storyboards", "PATCH", { id: project.id, revision: project.revision, plan })).project); await refresh(); setMessage("Changes validated and saved."); })}>Validate and save edits</button>
        <button className="btn-secondary" disabled={busy} onClick={() => perform(async () => { await api("/api/storyboards", "DELETE", { id: project.id }); setProject(null); setPlan(null); await refresh(); setMessage("Storyboard deleted. Source media remains in your library."); })}>Delete storyboard</button>
      </div>
      <RenderPanel key={project.id} projectId={project.id} revision={project.revision} disabled={busy || dirty || !!project.staleReason} />
    </section>}
  </div>;
}
