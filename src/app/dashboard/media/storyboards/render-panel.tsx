"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
type Job = { id: string; projectRevision: number; status: string; stage: string; progress: number; lastError: string | null; cancelRequested: boolean; outputAsset: { id: string; url: string; thumbnailUrl: string | null; filename: string } | null };
export function RenderPanel({ projectId, revision, disabled }: { projectId: string; revision: number; disabled: boolean }) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [resolution, setResolution] = useState(1080);
  const [captions, setCaptions] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let stopped = false;
    const refresh = async () => {
      try {
        const res = await fetch(`/api/render-jobs?projectId=${encodeURIComponent(projectId)}`);
        const data = await res.json();
        if (!res.ok) throw Error(data.error || "Cannot load renders.");
        if (!stopped) setJobs(data.jobs);
      } catch (error) { if (!stopped) setError(String(error instanceof Error ? error.message : error)); }
    };
    void refresh(); const timer = setInterval(refresh, 3000);
    return () => { stopped = true; clearInterval(timer); };
  }, [projectId]);
  async function submit(method: string, body: unknown) {
    setBusy(true); setError("");
    try {
      const res = await fetch("/api/render-jobs", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json();
      if (!res.ok) throw Error(data.error || "Render request failed.");
      setJobs(old => [data.job, ...old.filter(job => job.id !== data.job.id)]);
    } catch (error) { setError(error instanceof Error ? error.message : "Please try again."); }
    finally { setBusy(false); }
  }
  return <section className="card space-y-4 p-5">
    <h2 className="font-semibold">Render video</h2>
    <p className="text-sm text-slate-600">Render the saved revision into an MP4 with your media, text and brand end card. You can leave this page while it processes.</p>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    <label className="block text-sm">Resolution<select className="input" value={resolution} onChange={e => setResolution(Number(e.target.value))}><option value={1080}>1080p</option><option value={720}>720p</option></select></label>
    <label className="flex gap-2 text-sm"><input type="checkbox" checked={captions} onChange={e => { setCaptions(e.target.checked); setConfirmed(false); }} />Burn saved video captions into the export</label>
    {captions && <label className="flex gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />I reviewed the saved captions and their timing for the selected clips.</label>}
    <button className="btn-primary" disabled={disabled || busy || (captions && !confirmed)} onClick={() => submit("POST", { projectId, revision, options: { resolution, includeCaptions: captions, captionsConfirmed: confirmed } })}>Render saved revision {revision}</button>
    {disabled && <p className="text-sm text-amber-800">Save valid edits before rendering.</p>}
    {jobs.map(job => <article key={job.id} className="space-y-2 rounded-lg border p-3">
      <p className="text-sm">Revision {job.projectRevision} · {job.stage} · {job.progress}%</p>
      {["queued", "running"].includes(job.status) && <><progress className="w-full" max={100} value={job.progress} aria-label="Render progress" /><p className="text-xs text-slate-500">{job.status === "queued" ? "Waiting for the media worker." : "Composing your video."}</p><button className="btn-secondary" disabled={busy || job.cancelRequested} onClick={() => submit("PATCH", { id: job.id, action: "cancel" })}>Cancel render</button></>}
      {job.lastError && <p role="alert" className="text-sm text-red-700">{job.lastError}</p>}
      {(["failed", "cancelled"].includes(job.status) || (job.status === "succeeded" && !job.outputAsset)) && <button className="btn-secondary" disabled={busy} onClick={() => submit("PATCH", { id: job.id, action: "retry" })}>Retry render</button>}
      {job.outputAsset && <><video controls preload="metadata" src={job.outputAsset.url} poster={job.outputAsset.thumbnailUrl || undefined} className="max-h-96 w-full rounded" /><a className="text-sm text-teal-700 underline" href={job.outputAsset.url} download={job.outputAsset.filename}>Download MP4</a><p className="text-xs text-slate-500">Saved to your media library. Review the final video and choose ad copy before creating a campaign.</p><Link className="btn-primary inline-flex" href={`/dashboard/campaigns?mediaAssetId=${encodeURIComponent(job.outputAsset.id)}`}>Use video in campaign</Link></>}
    </article>)}
  </section>;
}
