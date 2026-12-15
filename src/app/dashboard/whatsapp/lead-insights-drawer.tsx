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
    base?: number;
    intentContribution: number;
    sentimentContribution: number;
    signalContribution: number;
    previousScore?: number;
  } | null;
  explanation?: string | null;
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
  explanation,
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
      <aside className="absolute inset-y-2 right-2 z-30 flex w-[min(100%,22rem)] flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-teal-700/70">
              Lead insights
            </div>
            <div className="font-semibold text-teal-950">{leadName}</div>
          </div>
          <button
            type="button"
            className="rounded-full p-2 text-teal-700 hover:bg-teal-50"
            onClick={onClose}
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          <div className="rounded-2xl bg-teal-50 p-3">
            <div className="text-[11px] uppercase text-[var(--brand)]">Intent score</div>
            <div className="font-display text-3xl font-semibold text-teal-950">
              {leadScore}
              <span className="ml-1 font-sans text-sm font-medium text-teal-700/70">/100</span>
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
            {explanation && (
              <p className="mt-2 text-xs leading-relaxed text-teal-800/80">{explanation}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-2xl bg-[#f0f5f4] p-3">
              <div className="text-[11px] uppercase text-teal-700/70">Intent</div>
              <div className="text-sm font-semibold text-teal-950">
                {intentLabel.replaceAll("_", " ")}
              </div>
              <div className="text-xs text-teal-700/60">{intentConfidence}%</div>
            </div>
            <div className="rounded-2xl bg-[#f0f5f4] p-3">
              <div className="text-[11px] uppercase text-teal-700/70">Sentiment</div>
              <div className="text-sm font-semibold capitalize text-teal-950">{sentiment}</div>
              <div className="text-xs text-teal-700/60">
                {sentimentScore != null ? `score ${sentimentScore}` : "—"}
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-[#f0f5f4] p-3">
            <div className="text-[11px] uppercase text-teal-700/70">Next follow-up</div>
            <div className="text-sm font-semibold text-teal-950">
              {followUpDelayHours === 0 ? "Escalate / stop now" : `${followUpDelayHours}h`}
            </div>
            {escalateToOwner && (
              <div className="mt-1 text-xs font-medium text-[var(--accent)]">Escalate to owner</div>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            <span className="badge rounded-full bg-teal-50 text-teal-800">Window: {windowLabel}</span>
            {doNotContact && (
              <span className="badge rounded-full bg-orange-50 text-[var(--accent)]">DNC</span>
            )}
            {optIn === false && (
              <span className="badge rounded-full bg-orange-50 text-[var(--accent)]">Opt-out</span>
            )}
            {holdReason && (
              <span className="badge rounded-full bg-teal-50 text-teal-800">Held: {holdReason}</span>
            )}
          </div>

          {breakdown && (
            <div className="space-y-1 text-xs text-teal-800/80">
              <div className="text-[11px] font-semibold uppercase text-teal-700/70">
                Score calculation
              </div>
              <div>
                Previous:{" "}
                <span className="font-semibold">
                  {breakdown.previousScore ?? breakdown.base ?? 0}
                </span>
              </div>
              <div>
                Intent:{" "}
                <span className="font-semibold">
                  {breakdown.intentContribution >= 0 ? "+" : ""}
                  {breakdown.intentContribution}
                </span>
              </div>
              <div>
                Sentiment:{" "}
                <span className="font-semibold">
                  {breakdown.sentimentContribution >= 0 ? "+" : ""}
                  {breakdown.sentimentContribution}
                </span>
              </div>
              <div>
                Behavioral signals:{" "}
                <span className="font-semibold">
                  {breakdown.signalContribution >= 0 ? "+" : ""}
                  {breakdown.signalContribution}
                </span>
              </div>
              <div>
                Result: <span className="font-semibold">{leadScore}/100</span>
              </div>
            </div>
          )}

          {signals.length > 0 && (
            <div>
              <div className="text-xs font-semibold uppercase text-teal-700/70">Signals</div>
              <ul className="mt-2 flex flex-wrap gap-2">
                {signals.map((s) => (
                  <li
                    key={s.id}
                    className={`badge rounded-full ${
                      s.weight >= 0
                        ? "bg-teal-50 text-teal-800"
                        : "bg-orange-50 text-[var(--accent)]"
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
