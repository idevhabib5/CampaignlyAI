"use client";

import { useEffect } from "react";
import { X } from "lucide-react";
import { StatusBadge } from "@/components/ui";

type BehavioralSignal = { id: string; label: string; weight: number };

type Props = {
  open: boolean;
  onClose: () => void;
  leadName: string;
  leadScore: number;
  leadScoreDelta?: number | null;
  intentLabel: string;
  intentConfidence: number;
  sentiment: string;
  sentimentScore?: number | null;
  followUpDelayHours: number;
  escalateToOwner: boolean;
  readyForConversion: boolean;
  windowLabel: string;
  doNotContact?: boolean;
  optIn?: boolean;
  holdReason?: string | null;
  breakdown?: {
    intentContribution: number;
    sentimentContribution: number;
    signalContribution: number;
  } | null;
  signals: BehavioralSignal[];
};

export function LeadInsightsDrawer({
  open,
  onClose,
  leadName,
  leadScore,
  leadScoreDelta,
  intentLabel,
  intentConfidence,
  sentiment,
  sentimentScore,
  followUpDelayHours,
  escalateToOwner,
  readyForConversion,
  windowLabel,
  doNotContact,
  optIn,
  holdReason,
  breakdown,
  signals,
}: Props) {
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <>
      <button
        type="button"
        aria-label="Close insights"
        className="absolute inset-0 z-20 bg-teal-950/20"
        onClick={onClose}
      />
      <aside className="absolute inset-y-0 right-0 z-30 flex w-[min(100%,22rem)] flex-col border-l border-[var(--line)] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Lead insights
            </div>
            <div className="font-semibold text-teal-950">{leadName}</div>
          </div>
          <button
            type="button"
            className="rounded-lg p-2 text-slate-500 hover:bg-teal-50"
            onClick={onClose}
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          <div className="rounded-xl bg-teal-50 p-3">
            <div className="text-[11px] uppercase text-teal-700">Lead score</div>
            <div className="font-display text-3xl font-semibold text-teal-950">
              {leadScore}
              {typeof leadScoreDelta === "number" && (
                <span className="ml-2 text-sm font-sans font-medium text-teal-700">
                  ({leadScoreDelta >= 0 ? "+" : ""}
                  {leadScoreDelta})
                </span>
              )}
            </div>
            {readyForConversion && (
              <div className="mt-2">
                <StatusBadge status="CONVERSION_READY" />
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg bg-slate-50 p-3">
              <div className="text-[11px] uppercase text-slate-500">Intent</div>
              <div className="text-sm font-semibold text-slate-900">
                {intentLabel.replaceAll("_", " ")}
              </div>
              <div className="text-xs text-slate-500">{intentConfidence}%</div>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <div className="text-[11px] uppercase text-slate-500">Sentiment</div>
              <div className="text-sm font-semibold capitalize text-slate-900">{sentiment}</div>
              <div className="text-xs text-slate-500">
                {sentimentScore != null ? `score ${sentimentScore}` : "—"}
              </div>
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 p-3">
            <div className="text-[11px] uppercase text-slate-500">Next follow-up</div>
            <div className="text-sm font-semibold text-slate-900">
              {followUpDelayHours === 0 ? "Escalate / stop now" : `${followUpDelayHours}h`}
            </div>
            {escalateToOwner && (
              <div className="mt-1 text-xs font-medium text-orange-700">Escalate to owner</div>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            <span className="badge bg-sky-50 text-sky-800">Window: {windowLabel}</span>
            {doNotContact && <span className="badge bg-red-50 text-red-700">DNC</span>}
            {optIn === false && <span className="badge bg-red-50 text-red-700">Opt-out</span>}
            {holdReason && (
              <span className="badge bg-amber-50 text-amber-800">Held: {holdReason}</span>
            )}
          </div>

          {breakdown && (
            <div className="space-y-1 text-xs text-slate-600">
              <div>
                Intent contribution:{" "}
                <span className="font-semibold">{breakdown.intentContribution}</span>
              </div>
              <div>
                Sentiment contribution:{" "}
                <span className="font-semibold">{breakdown.sentimentContribution}</span>
              </div>
              <div>
                Behavioral signals:{" "}
                <span className="font-semibold">{breakdown.signalContribution}</span>
              </div>
            </div>
          )}

          {signals.length > 0 && (
            <div>
              <div className="text-xs font-semibold uppercase text-slate-500">Signals</div>
              <ul className="mt-2 flex flex-wrap gap-2">
                {signals.map((s) => (
                  <li
                    key={s.id}
                    className={`badge ${
                      s.weight >= 0
                        ? "bg-emerald-50 text-emerald-800"
                        : "bg-red-50 text-red-700"
                    }`}
                  >
                    {s.label} ({s.weight >= 0 ? "+" : ""}
                    {s.weight})
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
