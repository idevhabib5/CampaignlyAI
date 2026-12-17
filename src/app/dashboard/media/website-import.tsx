"use client";
import { useEffect, useState } from "react";

type Candidate = { token: string; url: string; pageUrl: string; label: string; mediaType: "image" | "video"; externalHost: boolean };
export function WebsiteMediaImport({ onImported }: { onImported: (ids: string[]) => Promise<void> }) {
  const [website, setWebsite] = useState("");
  const [available, setAvailable] = useState(false);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [rights, setRights] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("Loading your business website…");
  const [errors, setErrors] = useState<string[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/media/import", { signal: controller.signal }).then(async response => {
      const data = await response.json();
      if (!response.ok) throw Error(data.error || "Could not load your business website.");
      setWebsite(data.website); setAvailable(true); setStatus("");
    }).catch(error => { if (!controller.signal.aborted) setStatus(error.message); });
    return () => controller.abort();
  }, []);
  async function scan() {
    setBusy(true); setErrors([]); setCandidates([]); setSelected([]); setRights(false);
    setStatus("Scanning your business website…");
    try {
      const response = await fetch("/api/media/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "scan" }) });
      const data = await response.json();
      if (!response.ok) throw Error(data.error || "Scan failed.");
      setCandidates(data.candidates);
      setStatus(data.candidates.length ? `Found ${data.candidates.length} files across ${data.pagesScanned} page(s). Select up to 10. Selections expire after 15 minutes.` : "No supported media found. You can upload your files directly.");
      setErrors(data.warnings || []);
    } catch (error) { setStatus(""); setErrors([error instanceof Error ? error.message : "Scan failed. Try again."]); }
    finally { setBusy(false); }
  }
  async function importSelected() {
    setBusy(true); setErrors([]);
    const ids: string[] = [];
    let imported = 0, duplicates = 0;
    const failures: string[] = [], failedTokens: string[] = [];
    try {
      for (let i = 0; i < selected.length; i++) {
        const token = selected[i];
        setStatus(`Importing ${i + 1} of ${selected.length}…`);
        try {
          const response = await fetch("/api/media/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "import", token, rightsConfirmed: rights }) });
          const data = await response.json();
          if (!response.ok) throw Error(data.error || "Import failed.");
          if (data.asset?.mediaType === "image") ids.push(data.asset.id);
          if (data.duplicate) duplicates++; else imported++;
        } catch (error) {
          failedTokens.push(token);
          const file = candidates.find(candidate => candidate.token === token);
          failures.push(`${file?.label || file?.url.split("/").pop()?.split("?")[0] || "File"}: ${error instanceof Error ? error.message : "Import failed. Try again."}`);
        }
      }
      setSelected(failedTokens); setErrors(failures);
      setStatus(`${imported} imported, ${duplicates} already in your library, ${failures.length} failed.`);
      await onImported([...new Set(ids)]);
    } catch { setErrors([...failures, "Could not refresh the library. Reload the page to see saved imports."]); }
    finally { setBusy(false); }
  }
  return <section className="card space-y-4 p-5" aria-labelledby="website-import-title">
    <div>
      <h2 id="website-import-title" className="font-semibold">Import from business website</h2>
      <p className="mt-1 text-sm text-slate-600">Find images and direct MP4/WebM videos on your approved website, then choose what to save. Embedded streaming players are not supported.</p>
      {website && <p className="mt-2 break-all text-sm font-medium">{website}</p>}
    </div>
    <button type="button" className="btn-secondary" disabled={!available || busy} onClick={scan}>{busy ? "Working…" : candidates.length ? "Scan again" : "Scan website"}</button>
    {status && <p role="status" className="text-sm text-slate-600">{status}</p>}
    {errors.length > 0 && <ul role="alert" className="space-y-1 text-sm text-amber-800">{errors.map((error, i) => <li key={i}>{error}</li>)}</ul>}
    {candidates.length > 0 && <>
      <div className="grid max-h-[560px] gap-3 overflow-y-auto sm:grid-cols-2 xl:grid-cols-3">
        {candidates.map(candidate => <div key={candidate.token} className="overflow-hidden rounded-lg border border-slate-200">
          <div className="aspect-video bg-slate-100">
            {candidate.mediaType === "image" ?
              // eslint-disable-next-line @next/next/no-img-element
              <img loading="lazy" src={`/api/media/import/preview?token=${encodeURIComponent(candidate.token)}`} alt={candidate.label || "Website image preview"} className="h-full w-full object-contain" /> :
              <video controls preload="none" className="h-full w-full" src={`/api/media/import/preview?token=${encodeURIComponent(candidate.token)}`} />}
          </div>
          <div className="space-y-2 p-3 text-xs">
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" checked={selected.includes(candidate.token)} disabled={busy || (selected.length >= 10 && !selected.includes(candidate.token))}
                onChange={event => setSelected(previous => event.target.checked ? [...previous, candidate.token] : previous.filter(token => token !== candidate.token))} />
              <span className="break-all">{candidate.label || new URL(candidate.url).pathname.split("/").pop() || candidate.mediaType}</span>
            </label>
            <p className="break-all text-slate-500">{candidate.mediaType} · {new URL(candidate.url).hostname}{candidate.externalHost ? " · linked media host" : ""}</p>
            <a href={candidate.pageUrl} target="_blank" rel="noopener noreferrer" className="text-teal-700 underline">View source page</a>
          </div>
        </div>)}
      </div>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={rights} disabled={busy} onChange={event => setRights(event.target.checked)} />I own or have permission to use the selected media for this business’s advertising.</label>
      <button type="button" className="btn-primary" disabled={busy || !rights || !selected.length} onClick={importSelected}>Import selected ({selected.length})</button>
      <p className="text-xs text-slate-500">Up to 25MB per file. Duplicate files are reused. Files that fail inspection are not added to the library.</p>
    </>}
  </section>;
}
