"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";
import { EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { parseJson } from "@/lib/utils";

type Message = {
  id: string;
  direction: string;
  sender: string;
  content: string;
  createdAt: string;
  deliveryStatus?: string;
  providerMessageId?: string | null;
};

type ScoringBreakdown = {
  intentLabel?: string;
  sentimentScore?: number;
  behavioralSignals?: Array<{ id: string; label: string; weight: number }>;
  scoringBreakdown?: {
    intentContribution: number;
    sentimentContribution: number;
    signalContribution: number;
    previousScore: number;
  };
  leadScoreDelta?: number;
  followUpDelayHours?: number;
  escalateToOwner?: boolean;
};

type NurtureJob = {
  id: string;
  status: string;
  holdReason?: string | null;
  dueAt: string;
};

type Conversation = {
  id: string;
  status: string;
  leadScore: number;
  sentiment: string;
  intent: string;
  intentConfidence: number;
  scoringBreakdown: string | null;
  readyForConversion: boolean;
  escalateToOwner: boolean;
  followUpDelayHours: number;
  serviceWindowExpiresAt?: string | null;
  lead: {
    id: string;
    name: string;
    phone: string | null;
    status: string;
    optIn?: boolean;
    doNotContact?: boolean;
  };
  messages: Message[];
  nurtureJobs?: NurtureJob[];
};

type Connection = {
  connected: boolean;
  status: string;
  displayNumber: string | null;
  templatesReady: boolean;
  mockMode: boolean;
};

type LastScored = {
  intentLabel: string;
  intent: string;
  intentConfidence: number;
  sentiment: string;
  sentimentScore: number;
  leadScore: number;
  leadScoreDelta: number;
  readyForConversion: boolean;
  escalateToOwner: boolean;
  followUpDelayHours: number;
  behavioralSignals: Array<{ id: string; label: string; weight: number }>;
  scoringBreakdown: {
    intentContribution: number;
    sentimentContribution: number;
    signalContribution: number;
    previousScore: number;
  };
};

const INTENT_PRESETS = [
  { label: "Book intent", content: "Yes I'm interested, can I book a call today?" },
  { label: "Pricing", content: "What's the price for a starter package?" },
  { label: "Schedule", content: "When are you available this week?" },
  { label: "Hesitant", content: "Still thinking about it, maybe later." },
  { label: "Info", content: "Tell me more about what you offer." },
  { label: "Opt out", content: "Please stop messaging me, not interested." },
];

function windowLabel(expiresAt?: string | null) {
  if (!expiresAt) return "Closed (template)";
  const ms = new Date(expiresAt).getTime() - Date.now();
  if (ms <= 0) return "Closed (template)";
  const hours = Math.max(1, Math.round(ms / 3600000));
  return `Open ~${hours}h`;
}

function formatTime(iso: string) {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

function initials(name: string) {
  return name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export default function WhatsAppPage() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [connection, setConnection] = useState<Connection | null>(null);
  const [platformNumber, setPlatformNumber] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [ownerMsg, setOwnerMsg] = useState("");
  const [notice, setNotice] = useState("");
  const [lastScored, setLastScored] = useState<LastScored | null>(null);
  const [inboxQuery, setInboxQuery] = useState("");
  const [leadCount, setLeadCount] = useState(0);
  const [exporting, setExporting] = useState(false);

  async function load() {
    const [waRes, leadsRes] = await Promise.all([fetch("/api/whatsapp"), fetch("/api/leads")]);
    const data = await waRes.json();
    const leadsData = await leadsRes.json().catch(() => ({}));
    setConversations(data.conversations || []);
    setConnection(data.connection || null);
    setPlatformNumber(data.platformNumber || data.connection?.displayNumber || null);
    setLeadCount(Array.isArray(leadsData.leads) ? leadsData.leads.length : 0);
    if (!activeId && data.conversations?.[0]) setActiveId(data.conversations[0].id);
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const active = conversations.find((c) => c.id === activeId) || null;

  const filtered = useMemo(() => {
    const q = inboxQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.lead.name.toLowerCase().includes(q) ||
        (c.lead.phone || "").toLowerCase().includes(q) ||
        c.intent.toLowerCase().includes(q)
    );
  }, [conversations, inboxQuery]);

  const persistedScoring = useMemo(() => {
    if (!active?.scoringBreakdown) return null;
    return parseJson<ScoringBreakdown>(active.scoringBreakdown, {});
  }, [active]);

  const heldJob = active?.nurtureJobs?.find((j) => j.status === "held");

  async function action(payload: Record<string, string>) {
    const needsConversation = !["run_followups", "connect", "disconnect"].includes(payload.action);
    if (needsConversation && !active) return;
    setBusy(true);
    setNotice("");
    const res = await fetch("/api/whatsapp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...(active && needsConversation ? { conversationId: active.id } : {}),
        ...payload,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice(data.error || "Action failed");
      setBusy(false);
      return;
    }
    if (data.connection) setConnection(data.connection);
    if (data.scored) {
      setLastScored({
        intentLabel: data.scored.intentLabel,
        intent: data.scored.intent,
        intentConfidence: data.scored.intentConfidence,
        sentiment: data.scored.sentiment,
        sentimentScore: data.scored.sentimentScore,
        leadScore: data.scored.leadScore,
        leadScoreDelta: data.scored.leadScoreDelta,
        readyForConversion: data.scored.readyForConversion,
        escalateToOwner: data.scored.escalateToOwner,
        followUpDelayHours: data.scored.followUpDelayHours,
        behavioralSignals: data.scored.behavioralSignals || [],
        scoringBreakdown: data.scored.scoringBreakdown,
      });
      if (data.scored.readyForConversion) {
        setNotice("Conversion-ready — owner notification created (score ≥ 70).");
      } else if (data.scored.intent === "rejection") {
        setNotice("Rejection detected — follow-ups stopped and lead marked DNC.");
      }
    }
    if (data.eligibility && !data.eligibility.ok) {
      setNotice(`Release checked gates: ${data.eligibility.reason}`);
    }
    setBusy(false);
    await load();
  }

  async function runFollowups() {
    setBusy(true);
    setNotice("");
    const res = await fetch("/api/whatsapp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "run_followups" }),
    });
    const data = await res.json();
    setNotice(data.message || `Processed ${data.processed || 0} follow-ups.`);
    if (data.conversations) setConversations(data.conversations);
    if (data.connection) setConnection(data.connection);
    setBusy(false);
  }

  async function exportCustomers() {
    setExporting(true);
    try {
      const res = await fetch("/api/leads?format=csv");
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `campaignly-customers-${Date.now()}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      setNotice(`Exported ${leadCount} customer(s) from ads/leads.`);
    } catch {
      setNotice("Could not export customers.");
    } finally {
      setExporting(false);
    }
  }

  async function sendOwner(e: FormEvent) {
    e.preventDefault();
    if (!ownerMsg.trim()) return;
    await action({ action: "send_owner", content: ownerMsg });
    setOwnerMsg("");
  }

  const displayIntent = lastScored?.intentLabel || persistedScoring?.intentLabel || active?.intent;
  const displaySignals =
    lastScored?.behavioralSignals || persistedScoring?.behavioralSignals || [];
  const displayBreakdown = lastScored?.scoringBreakdown || persistedScoring?.scoringBreakdown;

  return (
    <div>
      <PageHeader
        title="WhatsApp AI Agent"
        description="Shared Cloud inbox — chat, score, and export ad customers."
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              className="btn-secondary"
              disabled={exporting || loading}
              onClick={exportCustomers}
            >
              <Download className="h-4 w-4" />
              {exporting ? "Exporting…" : `Export customers${leadCount ? ` (${leadCount})` : ""}`}
            </button>
            {connection?.connected ? (
              <button
                className="btn-ghost text-red-700 dark:text-red-400"
                disabled={busy}
                onClick={() => action({ action: "disconnect" })}
              >
                Disconnect
              </button>
            ) : (
              <button
                className="btn-secondary"
                disabled={busy}
                onClick={() => action({ action: "connect" })}
              >
                Connect WhatsApp
              </button>
            )}
            <button className="btn-secondary" disabled={busy || loading} onClick={runFollowups}>
              {busy ? "Running jobs..." : "Run follow-up jobs"}
            </button>
          </div>
        }
      />

      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
        <StatusBadge status={connection?.status || "DISCONNECTED"} />
        {connection?.templatesReady && (
          <span className="badge bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
            Templates ready
          </span>
        )}
        <span className="badge bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
          {connection?.mockMode !== false ? "Mock Cloud API" : "Live Graph"}
        </span>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {platformNumber || connection?.displayNumber || "—"}
        </span>
      </div>

      {notice && (
        <div className="mb-3 rounded-lg bg-orange-50 px-3 py-2 text-sm text-orange-800 dark:bg-orange-950/50 dark:text-orange-200">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="text-sm text-slate-500">Loading conversations...</div>
      ) : conversations.length === 0 ? (
        <EmptyState
          title="No conversations yet"
          description="Sync Meta leads or wait for inbound WhatsApp messages to this number."
        />
      ) : (
        <div className="grid gap-4 xl:grid-cols-3">
          {/* Inbox — same col */}
          <div className="card flex max-h-[78vh] flex-col overflow-hidden xl:col-span-1">
            <div className="border-b border-[var(--line)] bg-[#008069] px-3 py-3 text-sm font-semibold text-white dark:bg-teal-800">
              Chats
            </div>
            <div className="border-b border-[var(--line)] p-2">
              <input
                className="input py-2 text-sm"
                placeholder="Search name or phone"
                value={inboxQuery}
                onChange={(e) => setInboxQuery(e.target.value)}
              />
            </div>
            <div className="flex-1 divide-y divide-[var(--line)] overflow-y-auto">
              {filtered.map((c) => {
                const last = c.messages[c.messages.length - 1];
                return (
                  <button
                    key={c.id}
                    onClick={() => {
                      setActiveId(c.id);
                      setLastScored(null);
                    }}
                    className={`flex w-full items-start gap-3 px-3 py-3 text-left transition hover:bg-teal-50/70 dark:hover:bg-teal-950/30 ${
                      activeId === c.id ? "bg-[#f0f2f5] dark:bg-teal-950/40" : ""
                    }`}
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-teal-700 text-xs font-bold text-white">
                      {initials(c.lead.name)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium text-slate-900 dark:text-slate-100">
                          {c.lead.name}
                        </span>
                        <span className="shrink-0 text-[10px] text-slate-500">
                          {last ? formatTime(last.createdAt) : ""}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                        {last?.content || c.intent.replaceAll("_", " ")}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        <span className="text-[10px] font-semibold text-teal-700 dark:text-teal-300">
                          {c.leadScore}
                        </span>
                        {c.readyForConversion && <StatusBadge status="CONVERSION_READY" />}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Thread + scoring — same xl:col-span-2 */}
          <div className="flex min-h-[520px] flex-col gap-4 xl:col-span-2">
            <div className="card flex min-h-[420px] flex-1 flex-col overflow-hidden">
              {!active ? (
                <div className="grid flex-1 place-items-center text-sm text-slate-500">
                  Select a conversation
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] bg-[#008069] px-4 py-2.5 text-white dark:bg-teal-800">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20 text-xs font-bold">
                        {initials(active.lead.name)}
                      </div>
                      <div>
                        <div className="font-semibold">{active.lead.name}</div>
                        <div className="text-[11px] text-white/80">
                          {active.lead.phone || "No phone"} · score {active.leadScore} ·{" "}
                          {windowLabel(active.serviceWindowExpiresAt)}
                          {heldJob ? ` · held: ${heldJob.holdReason}` : ""}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {active.status === "AI_ACTIVE" ? (
                        <button
                          className="rounded-md bg-white/15 px-3 py-1.5 text-xs font-semibold hover:bg-white/25"
                          disabled={busy}
                          onClick={() => action({ action: "takeover" })}
                        >
                          Takeover
                        </button>
                      ) : (
                        <button
                          className="rounded-md bg-white/15 px-3 py-1.5 text-xs font-semibold hover:bg-white/25"
                          disabled={busy || active.status === "CLOSED"}
                          onClick={() => action({ action: "release_to_ai" })}
                        >
                          Release to AI
                        </button>
                      )}
                      <button
                        className="rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-teal-900"
                        disabled={busy || active.status === "CLOSED" || !connection?.connected}
                        onClick={() => action({ action: "simulate_inbound" })}
                      >
                        Simulate reply
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5 border-b border-[var(--line)] bg-[var(--card)] px-3 py-2">
                    {INTENT_PRESETS.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        disabled={busy || active.status === "CLOSED" || !connection?.connected}
                        className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-teal-50 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-teal-950"
                        onClick={() =>
                          action({ action: "simulate_inbound", content: p.content })
                        }
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  <div
                    className="flex-1 space-y-2 overflow-y-auto px-3 py-4"
                    style={{
                      backgroundColor: "var(--wa-wallpaper)",
                      backgroundImage:
                        "url(\"data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23000000' fill-opacity='0.03'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E\")",
                    }}
                  >
                    {active.messages.map((m) => {
                      const outbound = m.direction === "outbound";
                      return (
                        <div
                          key={m.id}
                          className={`flex ${outbound ? "justify-end" : "justify-start"}`}
                        >
                          <div
                            className="max-w-[85%] rounded-lg px-3 py-2 text-sm shadow-sm"
                            style={{
                              backgroundColor: outbound ? "var(--wa-out)" : "var(--wa-in)",
                              color: "var(--ink)",
                            }}
                          >
                            <div className="mb-0.5 text-[10px] font-semibold uppercase opacity-60">
                              {m.sender}
                            </div>
                            <div className="whitespace-pre-wrap break-words">{m.content}</div>
                            <div className="mt-1 flex items-center justify-end gap-1.5 text-[10px] opacity-60">
                              <span>{formatTime(m.createdAt)}</span>
                              {m.deliveryStatus && <span>· {m.deliveryStatus}</span>}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <form
                    onSubmit={sendOwner}
                    className="flex gap-2 border-t border-[var(--line)] bg-[#f0f2f5] p-3 dark:bg-[var(--card)]"
                  >
                    <input
                      className="input rounded-full"
                      placeholder={
                        active.status === "MANUAL"
                          ? "Type a message"
                          : "Take over to type, or use presets"
                      }
                      value={ownerMsg}
                      onChange={(e) => setOwnerMsg(e.target.value)}
                      disabled={active.status === "CLOSED"}
                    />
                    <button
                      className="btn-primary rounded-full px-5"
                      disabled={
                        busy ||
                        !ownerMsg.trim() ||
                        active.status === "CLOSED" ||
                        !connection?.connected
                      }
                    >
                      Send
                    </button>
                  </form>
                </>
              )}
            </div>

            {active && (
              <div className="card p-4">
                <div className="font-semibold text-teal-950 dark:text-teal-100">
                  Intent & sentiment score
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Scoring stays in this column — denser WhatsApp chat above.
                </p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-lg bg-teal-50 p-3 dark:bg-teal-950/40">
                    <div className="text-[11px] uppercase text-teal-700 dark:text-teal-300">
                      Lead score
                    </div>
                    <div className="font-display text-2xl font-semibold text-teal-950 dark:text-teal-100">
                      {lastScored?.leadScore ?? active.leadScore}
                      {lastScored && (
                        <span className="ml-2 text-sm font-sans font-medium text-teal-700 dark:text-teal-300">
                          ({lastScored.leadScoreDelta >= 0 ? "+" : ""}
                          {lastScored.leadScoreDelta})
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-900/50">
                    <div className="text-[11px] uppercase text-slate-500">Intent</div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {(displayIntent || "unknown").toString().replaceAll("_", " ")}
                    </div>
                    <div className="text-xs text-slate-500">
                      confidence {lastScored?.intentConfidence ?? active.intentConfidence}%
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-900/50">
                    <div className="text-[11px] uppercase text-slate-500">Sentiment</div>
                    <div className="text-sm font-semibold capitalize text-slate-900 dark:text-slate-100">
                      {lastScored?.sentiment ?? active.sentiment}
                    </div>
                    <div className="text-xs text-slate-500">
                      score{" "}
                      {lastScored?.sentimentScore ??
                        persistedScoring?.sentimentScore ??
                        "—"}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-900/50">
                    <div className="text-[11px] uppercase text-slate-500">Next follow-up</div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {(lastScored?.followUpDelayHours ?? active.followUpDelayHours) === 0
                        ? "Escalate / stop now"
                        : `${lastScored?.followUpDelayHours ?? active.followUpDelayHours}h`}
                    </div>
                    {(lastScored?.escalateToOwner ?? active.escalateToOwner) && (
                      <div className="text-xs font-medium text-orange-700 dark:text-orange-300">
                        Escalate to owner
                      </div>
                    )}
                  </div>
                </div>

                {displayBreakdown && (
                  <div className="mt-3 grid gap-2 text-xs text-slate-600 dark:text-slate-400 sm:grid-cols-3">
                    <div>
                      Intent contribution:{" "}
                      <span className="font-semibold">{displayBreakdown.intentContribution}</span>
                    </div>
                    <div>
                      Sentiment contribution:{" "}
                      <span className="font-semibold">{displayBreakdown.sentimentContribution}</span>
                    </div>
                    <div>
                      Behavioral signals:{" "}
                      <span className="font-semibold">{displayBreakdown.signalContribution}</span>
                    </div>
                  </div>
                )}

                {displaySignals.length > 0 && (
                  <div className="mt-3">
                    <div className="text-xs font-semibold uppercase text-slate-500">
                      Behavioral signals
                    </div>
                    <ul className="mt-2 flex flex-wrap gap-2">
                      {displaySignals.map((s) => (
                        <li
                          key={s.id}
                          className={`badge ${
                            s.weight >= 0
                              ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                              : "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300"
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
            )}
          </div>
        </div>
      )}
    </div>
  );
}
