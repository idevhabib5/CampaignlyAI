"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
type Job = { id: string; projectId: string | null; projectRevision: number; status: string; stage: string; progress: number; lastError: string | null; outputAsset: { id: string; filename: string } | null };
export function RenderActivity() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      try {
        const response = await fetch("/api/render-jobs"); const data = await response.json();
        if (!response.ok) throw Error(data.error || "Cannot load video progress.");
        if (!stopped) { setJobs(data.jobs); setError(""); }
      } catch (error) { if (!stopped) setError(error instanceof Error ? error.message : "Cannot load video progress."); }
      finally { if (!stopped) timer = setTimeout(refresh, 5000); }
    };
    void refresh();
    return () => { stopped = true; clearTimeout(timer); };
  }, []);
  if (!jobs.length && !error) return null;
  const visible = [...jobs].sort((a, b) => Number(["queued", "running"].includes(b.status)) - Number(["queued", "running"].includes(a.status))).slice(0, 6);
  return <section className="card mb-4 space-y-3 p-4" aria-label="Video render activity">
    <h2 className="font-semibold">Video render activity</h2>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {visible.map(job => <div key={job.id} className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-sm">
      <div><p>{job.outputAsset?.filename || `Storyboard revision ${job.projectRevision}`} · {job.stage} ({job.progress}%)</p>{job.lastError && <p className="text-xs text-red-700">{job.lastError}</p>}</div>
      <div className="flex gap-3">{job.projectId && <Link className="text-teal-700 underline" href={`/dashboard/media/storyboards?projectId=${encodeURIComponent(job.projectId)}`}>View render</Link>}{job.status === "succeeded" && job.outputAsset && <Link className="text-teal-700 underline" href={`/dashboard/campaigns?mediaAssetId=${encodeURIComponent(job.outputAsset.id)}`}>Use in campaign</Link>}</div>
    </div>)}
  </section>;
}
