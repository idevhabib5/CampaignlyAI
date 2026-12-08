"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  Download,
  MoreVertical,
  PanelRight,
  Plug,
  Unplug,
  RefreshCw,
  MessageSquarePlus,
} from "lucide-react";
import { EmptyState, StatusBadge } from "@/components/ui";
import { parseJson } from "@/lib/utils";
import { LeadInsightsDrawer } from "./lead-insights-drawer";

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
  const [leadCount, setLeadCount] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [opsOpen, setOpsOpen] = useState(false);
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [inboxQuery, setInboxQuery] = useState("");
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const opsRef = useRef<HTMLDivElement | null>(null);

  async function load() {
    const [res, leadsRes] = await Promise.all([fetch("/api/whatsapp"), fetch("/api/leads")]);
    const data = await res.json();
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

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (!opsRef.current?.contains(e.target as Node)) setOpsOpen(false);
    }
    if (opsOpen) document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [opsOpen]);

  const active = conversations.find((c) => c.id === activeId) || null;

  const filtered = useMemo(() => {
    const q = inboxQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.lead.name.toLowerCase().includes(q) ||
        (c.lead.phone || "").toLowerCase().includes(q)
    );
  }, [conversations, inboxQuery]);

  const persistedScoring = useMemo(() => {
    if (!active?.scoringBreakdown) return null;
    return parseJson<ScoringBreakdown>(active.scoringBreakdown, {});
  }, [active]);

  const heldJob = active?.nurtureJobs?.find((j) => j.status === "held");
  const lastMessageId = active?.messages?.at(-1)?.id;

  useEffect(() => {
    const el = chatScrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [active?.id, active?.messages?.length, lastMessageId]);

  async function action(payload: Record<string, string>) {
    const needsConversation = !["run_followups", "connect", "disconnect"].includes(payload.action);
    if (needsConversation && !active) return;
    setBusy(true);
    setNotice("");
    setOpsOpen(false);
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
        setNotice("Lead ready to convert — notification created.");
      } else if (data.scored.intent === "rejection") {
        setNotice("Lead opted out — conversation closed.");
      }
    }
    if (data.eligibility && !data.eligibility.ok) {
      setNotice(`Gates: ${data.eligibility.reason}`);
    }
    setBusy(false);
    await load();
  }

  async function runFollowups() {
    setBusy(true);
    setNotice("");
    setOpsOpen(false);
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

  async function sendOwner(e: FormEvent) {
    e.preventDefault();
    if (!ownerMsg.trim()) return;
    await action({ action: "send_owner", content: ownerMsg });
    setOwnerMsg("");
  }

  async function exportCustomers() {
    setExporting(true);
    setOpsOpen(false);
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
      setNotice(`Exported ${leadCount} customer(s).`);
    } catch {
      setNotice("Could not export customers.");
    } finally {
      setExporting(false);
    }
  }

  const displayIntent = lastScored?.intentLabel || persistedScoring?.intentLabel || active?.intent;
  const displaySignals =
    lastScored?.behavioralSignals || persistedScoring?.behavioralSignals || [];
  const displayBreakdown = lastScored?.scoringBreakdown || persistedScoring?.scoringBreakdown;
  const cloudNumber = platformNumber || connection?.displayNumber || "+923196019475";

  return (
    <div className="-m-4 flex h-[calc(100vh-3.5rem)] flex-col md:-m-6 md:h-[calc(100vh-3.5rem)]">
      {/* Slim top bar */}
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--line)] bg-white px-4 py-2.5">
        <div className="min-w-0">
          <div className="font-display text-lg font-semibold text-teal-950">WhatsApp</div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <StatusBadge status={connection?.status || "DISCONNECTED"} />
            <span className="font-medium text-teal-800">{cloudNumber}</span>
            <span>— inbound messages appear here</span>
          </div>
        </div>
        <div className="relative" ref={opsRef}>
          <button
            type="button"
            className="rounded-lg p-2 text-slate-600 hover:bg-teal-50"
            aria-label="More actions"
            onClick={() => setOpsOpen((o) => !o)}
          >
            <MoreVertical className="h-5 w-5" />
          </button>
          {opsOpen && (
            <div className="absolute right-0 z-40 mt-1 w-56 rounded-xl border border-[var(--line)] bg-white py-1 shadow-lg">
              <button
                type="button"
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-teal-50"
                disabled={exporting || loading}
                onClick={exportCustomers}
              >
                <Download className="h-4 w-4 text-teal-700" />
                Export customers{leadCount ? ` (${leadCount})` : ""}
              </button>
              {connection?.connected ? (
                <button
                  type="button"
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-red-700 hover:bg-red-50"
                  disabled={busy}
                  onClick={() => action({ action: "disconnect" })}
                >
                  <Unplug className="h-4 w-4" />
                  Disconnect
                </button>
              ) : (
                <button
                  type="button"
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-teal-50"
                  disabled={busy}
                  onClick={() => action({ action: "connect" })}
                >
                  <Plug className="h-4 w-4 text-teal-700" />
                  Connect
                </button>
              )}
              <button
                type="button"
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-teal-50"
                disabled={busy || loading}
                onClick={runFollowups}
              >
                <RefreshCw className="h-4 w-4 text-teal-700" />
                Run follow-up jobs
              </button>
              <button
                type="button"
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-teal-50"
                disabled={busy || !active || active.status === "CLOSED" || !connection?.connected}
                onClick={() => action({ action: "simulate_inbound" })}
              >
                <MessageSquarePlus className="h-4 w-4 text-teal-700" />
                Simulate lead reply
              </button>
            </div>
          )}
        </div>
      </div>

      {notice && (
        <div className="shrink-0 border-b border-orange-100 bg-orange-50 px-4 py-2 text-sm text-orange-800">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="grid flex-1 place-items-center text-sm text-slate-500">Loading…</div>
      ) : conversations.length === 0 ? (
        <div className="flex flex-1 items-center justify-center p-6">
          <EmptyState
            title="No conversations yet"
            description="Inbound WhatsApp messages to your Cloud number will appear here."
          />
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[minmax(16rem,22rem)_1fr]">
          {/* Inbox */}
          <div className="flex min-h-0 flex-col border-r border-[var(--line)] bg-white">
            <div className="shrink-0 border-b border-[var(--line)] bg-teal-700 px-3 py-3 text-sm font-semibold text-white">
              Chats
            </div>
            <div className="shrink-0 border-b border-[var(--line)] p-2">
              <input
                className="input py-2 text-sm"
                placeholder="Search or start a chat"
                value={inboxQuery}
                onChange={(e) => setInboxQuery(e.target.value)}
              />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {filtered.map((c) => {
                const last = c.messages[c.messages.length - 1];
                const selected = activeId === c.id;
                return (
                  <button
                    key={c.id}
                    onClick={() => {
                      setActiveId(c.id);
                      setLastScored(null);
                      setInsightsOpen(false);
                    }}
                    className={`flex w-full items-start gap-3 border-b border-[var(--line)] px-3 py-3 text-left transition ${
                      selected ? "bg-teal-50" : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-teal-700 text-xs font-bold text-white">
                      {initials(c.lead.name)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium text-slate-900">{c.lead.name}</span>
                        <span className="shrink-0 text-[10px] text-slate-500">
                          {last ? formatTime(last.createdAt) : ""}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-xs text-slate-500">
                        {last?.content || c.lead.phone || "No messages"}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5">
                        <span className="text-[10px] font-semibold text-teal-700">{c.leadScore}</span>
                        {c.readyForConversion && (
                          <span className="text-[10px] font-semibold text-orange-600">Ready</span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Thread */}
          <div className="relative flex min-h-0 min-w-0 flex-col bg-[#e8f0ee]">
            {!active ? (
              <div className="grid flex-1 place-items-center text-sm text-slate-500">
                Select a conversation
              </div>
            ) : (
              <>
                <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--line)] bg-teal-700 px-4 py-2.5 text-white">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20 text-xs font-bold">
                      {initials(active.lead.name)}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate font-semibold">{active.lead.name}</div>
                      <div className="truncate text-[11px] text-white/80">
                        {active.lead.phone || "No phone"} · score {active.leadScore}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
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
                      className="inline-flex items-center gap-1 rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-teal-900"
                      onClick={() => setInsightsOpen(true)}
                    >
                      <PanelRight className="h-3.5 w-3.5" />
                      Insights
                    </button>
                  </div>
                </div>

                <div ref={chatScrollRef} className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
                  <div className="flex min-h-full flex-col justify-end gap-2">
                    {active.messages.map((m) => {
                      const outbound = m.direction === "outbound";
                      return (
                        <div
                          key={m.id}
                          className={`flex ${outbound ? "justify-end" : "justify-start"}`}
                        >
                          <div
                            className={`max-w-[min(85%,28rem)] rounded-lg px-3 py-2 text-sm shadow-sm ${
                              outbound
                                ? "bg-[#cfe8e4] text-slate-900"
                                : "bg-white text-slate-800"
                            }`}
                          >
                            <div className="whitespace-pre-wrap break-words">{m.content}</div>
                            <div className="mt-1 flex justify-end gap-1.5 text-[10px] text-slate-500">
                              <span>{formatTime(m.createdAt)}</span>
                              {m.deliveryStatus && <span>· {m.deliveryStatus}</span>}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="shrink-0 border-t border-[var(--line)] bg-[#f0f5f4]">
                  <div className="flex flex-wrap gap-1.5 px-3 pt-2">
                    {INTENT_PRESETS.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        disabled={busy || active.status === "CLOSED" || !connection?.connected}
                        className="rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-teal-50"
                        onClick={() =>
                          action({ action: "simulate_inbound", content: p.content })
                        }
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  <form onSubmit={sendOwner} className="flex gap-2 p-3 pt-2">
                    <input
                      className="input rounded-full"
                      placeholder={
                        active.status === "MANUAL"
                          ? "Type a message"
                          : "Take over to type a message"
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
                </div>

                <LeadInsightsDrawer
                  open={insightsOpen}
                  onClose={() => setInsightsOpen(false)}
                  leadName={active.lead.name}
                  leadScore={lastScored?.leadScore ?? active.leadScore}
                  leadScoreDelta={lastScored?.leadScoreDelta}
                  intentLabel={(displayIntent || "unknown").toString()}
                  intentConfidence={lastScored?.intentConfidence ?? active.intentConfidence}
                  sentiment={lastScored?.sentiment ?? active.sentiment}
                  sentimentScore={
                    lastScored?.sentimentScore ?? persistedScoring?.sentimentScore ?? null
                  }
                  followUpDelayHours={
                    lastScored?.followUpDelayHours ?? active.followUpDelayHours
                  }
                  escalateToOwner={lastScored?.escalateToOwner ?? active.escalateToOwner}
                  readyForConversion={
                    lastScored?.readyForConversion ?? active.readyForConversion
                  }
                  windowLabel={windowLabel(active.serviceWindowExpiresAt)}
                  doNotContact={active.lead.doNotContact}
                  optIn={active.lead.optIn}
                  holdReason={heldJob?.holdReason}
                  breakdown={displayBreakdown || null}
                  signals={displaySignals}
                />
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
