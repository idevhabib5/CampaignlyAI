"use client";

import Link from "next/link";
import { useState } from "react";
import type { Draft } from "@/lib/services/ads/photo";

export function DraftCard({ draft, businessName }: { draft: Draft; businessName: string }) {
  const [placement, setPlacement] = useState<"Facebook" | "Instagram">("Facebook");
  const instagram = placement === "Instagram";
  return (
    <article className="card min-w-0 overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <span className="text-xs font-semibold text-teal-800">DRAFT · VERSION {draft.revision}</span>
        <div className="flex rounded-full bg-slate-100 p-1" aria-label="Preview placement">
          {(["Facebook", "Instagram"] as const).map((name) => <button key={name} type="button" aria-pressed={placement === name} onClick={() => setPlacement(name)} className={`rounded-full px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 ${placement === name ? "bg-teal-800 text-white shadow-sm" : "text-slate-700 hover:bg-white"}`}>{name}</button>)}
        </div>
      </div>
      <Link href={`?id=${draft.id}`} aria-label={`Preview ${draft.headline} as an ${placement} feed ad`} className="block p-3 sm:p-4">
        <div className="mx-auto max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-sm">
          <div className="flex items-center gap-3 px-3 py-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-teal-800 font-bold text-white">{businessName.trim().charAt(0).toUpperCase() || "B"}</span>
            <span className="min-w-0"><span className="block truncate text-sm font-semibold">{businessName}</span><span className="block text-xs text-slate-500">Sponsored · {instagram ? "Instagram" : "Facebook"}</span></span>
            <span aria-hidden="true" className="ml-auto text-slate-500">•••</span>
          </div>
          {!instagram && <p className="line-clamp-3 whitespace-pre-line break-words px-3 pb-3 text-sm leading-relaxed">{draft.primaryText}</p>}
          <div className="aspect-square bg-slate-50">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {draft.url ? <img loading="lazy" src={draft.url} alt={draft.headline} className="size-full object-contain" /> : <div className="grid size-full place-items-center text-sm text-slate-500">Preview unavailable</div>}
          </div>
          <div className="flex items-center justify-between gap-2 bg-slate-50 px-3 py-3">
            <span className="min-w-0"><span className="block text-[11px] uppercase tracking-wide text-slate-500">{businessName}</span><span className="mt-0.5 block line-clamp-2 break-words text-sm font-semibold">{draft.headline}</span></span>
            <span className="shrink-0 rounded-md bg-slate-200 px-3 py-2 text-xs font-semibold">{draft.cta}</span>
          </div>
          {instagram && <p className="line-clamp-2 whitespace-pre-line break-words px-3 py-3 text-sm leading-relaxed">{draft.primaryText}</p>}
        </div>
        <p className="mt-2 text-center text-xs text-slate-500">Feed preview simulation · Meta may render placements differently</p>
      </Link>
      <div className="flex flex-wrap items-center gap-4 px-4 pb-4 text-sm font-semibold text-teal-800">
        <Link className="btn-primary" href={`?id=${draft.id}`}>Open preview</Link>
        <Link href={`?id=${draft.id}&edit=1`}>Edit</Link>
        <Link href={`?id=${draft.id}&copy=1`}>Duplicate</Link>
      </div>
    </article>
  );
}
