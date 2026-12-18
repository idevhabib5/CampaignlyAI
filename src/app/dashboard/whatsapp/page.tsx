"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  Download,
  MoreVertical,
  PanelLeft,
  PanelLeftClose,
  PanelRight,
  Plug,
  Unplug,
  RefreshCw,
  MessageSquarePlus,
  MessageCirclePlus,
  Megaphone,
  Trash2,
  Eraser,
} from "lucide-react";
import { EmptyState, ProfileMenu, StatusBadge, useDashboardChrome } from "@/components/ui";
import { parseJson } from "@/lib/utils";
import { LeadInsightsDrawer } from "./lead-insights-drawer";
import { WhatsAppCampaignDialog } from "./campaigns-dialog";
import { WhatsAppEmbeddedSignupButton } from "@/components/whatsapp/embedded-signup";

function looksLikePhone(value: string) {
  const digits = value.replace(/\D/g, "");
  return digits.length >= 8 && digits.length <= 15;
}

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
    base?: number;
    intentContribution: number;
    sentimentContribution: number;
    signalContribution: number;
    previousScore: number;
  };
  explanation?: string;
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
    source?: string;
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
  liveCloud: boolean;
  embeddedSignup?: {
    enabled: boolean;
    appId: string | null;
    configId: string | null;
    graphVersion: string;
  };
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
    base?: number;
    intentContribution: number;
    sentimentContribution: number;
    signalContribution: number;
    previousScore: number;
  };
  explanation?: string;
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
  const { collapsed, toggleSidebar, user, logout } = useDashboardChrome();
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
  const [chatFilter, setChatFilter] = useState<"all" | "inbound" | "outbound">("all");
  const [campaignDialogOpen, setCampaignDialogOpen] = useState(false);
  const [startingChat, setStartingChat] = useState(false);
  const [threadMenuOpen, setThreadMenuOpen] = useState(false);
  const [messageMenuId, setMessageMenuId] = useState<string | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const opsRef = useRef<HTMLDivElement | null>(null);
  const threadMenuRef = useRef<HTMLDivElement | null>(null);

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
      const target = e.target as Node;
      if (!opsRef.current?.contains(target)) setOpsOpen(false);
      if (!threadMenuRef.current?.contains(target)) setThreadMenuOpen(false);
      if (!(target as Element).closest?.("[data-message-menu]")) setMessageMenuId(null);
    }
    if (opsOpen || threadMenuOpen || messageMenuId) {
      document.addEventListener("mousedown", onDocClick);
    }
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [opsOpen, threadMenuOpen, messageMenuId]);

  const active = conversations.find((c) => c.id === activeId) || null;

  useEffect(() => {
    if (busy || loading || startingChat || !connection?.liveCloud) return;
    const controller = new AbortController();
    let pending = false;
    async function refresh() {
      if (pending || document.hidden) return;
      pending = true;
      try {
        const res = await fetch("/api/whatsapp?refresh=1", {
          cache: "no-store", signal: controller.signal,
        });
        if (!res.ok) return;
        const { conversations: rows } = await res.json();
        if (!Array.isArray(rows) || controller.signal.aborted) return;
        setConversations(rows);
        setActiveId(id => id ?? rows[0]?.id ?? null);
      } catch {
        // Retain the visible thread through a transient network error.
      } finally {
        pending = false;
      }
    }
    const timer = window.setInterval(refresh, 4000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [busy, loading, startingChat, connection?.liveCloud]);

  const filtered = useMemo(() => {
    const q = inboxQuery.trim().toLowerCase();
    return conversations.filter((conversation) => {
      const first = conversation.messages[0];
      const direction = first?.direction === "inbound"
        ? "inbound"
        : first?.direction === "outbound" || conversation.lead.source?.includes("outbound") || conversation.lead.source === "whatsapp_excel_import"
          ? "outbound"
          : "inbound";
      const matchesDirection = chatFilter === "all" || direction === chatFilter;
      const matchesQuery = !q || conversation.lead.name.toLowerCase().includes(q) || (conversation.lead.phone || "").toLowerCase().includes(q);
      return matchesDirection && matchesQuery;
    });
  }, [conversations, inboxQuery, chatFilter]);

  useEffect(() => {
    if (activeId && filtered.some((conversation) => conversation.id === activeId)) return;
    setActiveId(filtered[0]?.id || null);
  }, [activeId, filtered]);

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
    setThreadMenuOpen(false);
    setMessageMenuId(null);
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
    if (data.conversations) {
      setConversations(data.conversations);
      if (payload.action === "delete_conversation") {
        const nextId = data.conversations[0]?.id ?? null;
        setActiveId(nextId);
        setLastScored(null);
        setInsightsOpen(false);
      }
    }
    if (data.message && ["delete_message", "clear_chat", "delete_conversation"].includes(payload.action)) {
      setNotice(data.message);
    }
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
        explanation: data.scored.explanation,
      });
      if (data.scored.readyForConversion) {
        setNotice(
          `Intent score ${data.scored.leadScore}/100 (Δ${data.scored.leadScoreDelta >= 0 ? "+" : ""}${data.scored.leadScoreDelta}) — ready to convert.`
        );
      } else if (data.scored.intent === "rejection") {
        setNotice("Lead opted out — conversation closed.");
      } else {
        setNotice(
          `Intent score ${data.scored.leadScore}/100 (Δ${data.scored.leadScoreDelta >= 0 ? "+" : ""}${data.scored.leadScoreDelta}) · ${data.scored.intentLabel}`
        );
      }
    }
    if (data.eligibility && !data.eligibility.ok) {
      setNotice(`Gates: ${data.eligibility.reason}`);
    }
    setBusy(false);
    if (!data.conversations) await load();
  }

  async function deleteMessage(messageId: string) {
    if (!active || busy) return;
    if (!window.confirm("Delete this message for you? This cannot be undone.")) return;
    await action({ action: "delete_message", messageId });
  }

  async function clearChat() {
    if (!active || busy) return;
    if (!window.confirm("Clear all messages in this chat? This cannot be undone.")) return;
    await action({ action: "clear_chat" });
  }

  async function deleteChat() {
    if (!active || busy) return;
    if (!window.confirm("Delete this chat? Messages will be removed. This cannot be undone.")) return;
    await action({ action: "delete_conversation" });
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

  async function startChatFromSearch() {
    const phone = inboxQuery.trim();
    if (!looksLikePhone(phone)) {
      setNotice("Enter a phone number with country code to start a chat.");
      return;
    }
    setStartingChat(true);
    setNotice("");
    try {
      const res = await fetch("/api/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start_chat", phone }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice(data.error || "Could not start chat");
        return;
      }
      if (data.conversations) setConversations(data.conversations);
      if (data.conversation?.id) {
        setActiveId(data.conversation.id);
        setLastScored(null);
        setInsightsOpen(false);
        setInboxQuery("");
      }
      setNotice(data.message || "Chat ready.");
    } catch {
      setNotice("Could not start chat.");
    } finally {
      setStartingChat(false);
    }
  }

  const phoneStartCandidate = looksLikePhone(inboxQuery) ? inboxQuery.trim() : null;
  const displayIntent = lastScored?.intentLabel || persistedScoring?.intentLabel || active?.intent;
  const displaySignals =
    lastScored?.behavioralSignals || persistedScoring?.behavioralSignals || [];
  const displayBreakdown = lastScored?.scoringBreakdown || persistedScoring?.scoringBreakdown;
  const cloudNumber = platformNumber || connection?.displayNumber || "+923196019475";

  return (
    <div className="flex h-[calc(100vh-2.75rem)] flex-col bg-[var(--surface)] p-1.5 md:h-screen md:p-2">
      {/* WhatsApp-style shell — owns top chrome on this route */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-white shadow-sm">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--line)] bg-[var(--brand)] px-3 py-2.5 text-white md:px-4">
          <div className="flex min-w-0 items-center gap-1.5">
            <button
              type="button"
              className="hidden rounded-full p-2 text-white/90 hover:bg-white/15 md:inline-flex"
              onClick={toggleSidebar}
              aria-label={collapsed ? "Show sidebar" : "Hide sidebar"}
            >
              {collapsed ? <PanelLeft className="h-5 w-5" /> : <PanelLeftClose className="h-5 w-5" />}
            </button>
            <div className="font-display text-lg font-semibold tracking-tight">WhatsApp</div>
          </div>
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <div className="hidden min-w-0 flex-wrap items-center justify-end gap-2 text-xs sm:flex">
              <StatusBadge status={connection?.status || "DISCONNECTED"} />
              <span className="font-semibold text-white">{cloudNumber}</span>
              <span className="truncate text-white/75">{connection?.liveCloud ? "WhatsApp Cloud API" : "Demo mode"}</span>
            </div>
            <div className="relative shrink-0" ref={opsRef}>
              <button
                type="button"
                className="rounded-full p-2 text-white/90 hover:bg-white/15"
                aria-label="More actions"
                onClick={() => setOpsOpen((o) => !o)}
              >
                <MoreVertical className="h-5 w-5" />
              </button>
              {opsOpen && (
                <div className="absolute right-0 z-40 mt-1 w-56 overflow-hidden rounded-2xl border border-[var(--line)] bg-white py-1 text-teal-950 shadow-lg">
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-teal-50"
                    disabled={exporting || loading}
                    onClick={exportCustomers}
                  >
                    <Download className="h-4 w-4 text-[var(--brand)]" />
                    Export customers{leadCount ? ` (${leadCount})` : ""}
                  </button>
                  {connection?.connected ? (
                    <button
                      type="button"
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-[var(--accent)] hover:bg-orange-50"
                      disabled={busy}
                      onClick={() => action({ action: "disconnect" })}
                    >
                      <Unplug className="h-4 w-4" />
                      Disconnect
                    </button>
                  ) : connection?.embeddedSignup?.enabled &&
                    connection.embeddedSignup.appId &&
                    connection.embeddedSignup.configId ? (
                    <div className="px-3 py-2">
                      <WhatsAppEmbeddedSignupButton
                        appId={connection.embeddedSignup.appId}
                        configId={connection.embeddedSignup.configId}
                        graphVersion={connection.embeddedSignup.graphVersion}
                        disabled={busy}
                        className="flex w-full items-center gap-2 rounded-lg bg-[#1877f2] px-3 py-2 text-left text-sm font-semibold text-white hover:bg-[#166fe5] disabled:opacity-60"
                        onError={(message) => {
                          if (message) setNotice(message);
                        }}
                        onConnected={(payload) => {
                          setNotice(payload.message || "WhatsApp connected.");
                          void load();
                        }}
                      />
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-teal-50"
                      disabled={busy}
                      onClick={() => action({ action: "connect" })}
                    >
                      <Plug className="h-4 w-4 text-[var(--brand)]" />
                      Connect
                    </button>
                  )}
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-teal-50"
                    disabled={busy || loading}
                    onClick={runFollowups}
                  >
                    <RefreshCw className="h-4 w-4 text-[var(--brand)]" />
                    Run follow-up jobs
                  </button>
                  {connection?.mockMode && <button
                    type="button"
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-teal-50"
                    disabled={busy || !active || active.status === "CLOSED" || !connection?.connected}
                    onClick={() => action({ action: "simulate_inbound" })}
                  >
                    <MessageSquarePlus className="h-4 w-4 text-[var(--brand)]" />
                    Simulate lead reply
                  </button>}
                </div>
              )}
            </div>
            <ProfileMenu user={user} logout={logout} variant="brand" />
          </div>
        </div>

        {/* Compact status on small screens */}
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-teal-800/20 bg-[var(--brand)] px-3 pb-2 text-xs text-white sm:hidden">
          <StatusBadge status={connection?.status || "DISCONNECTED"} />
          <span className="font-semibold">{cloudNumber}</span>
          <span className="text-white/75">{connection?.liveCloud ? "WhatsApp Cloud API" : "Demo mode"}</span>
        </div>

        {notice && (
          <div className="shrink-0 border-b border-orange-100 bg-orange-50 px-4 py-2 text-sm text-[var(--accent)]">
            {notice}
          </div>
        )}

        {loading ? (
          <div className="grid flex-1 place-items-center text-sm text-teal-700/70">Loading…</div>
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[minmax(16rem,22rem)_1fr]">
            {/* Inbox */}
            <div className="flex min-h-0 flex-col border-r border-[var(--line)] bg-white">
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--line)] bg-[#f0f5f4] px-3 py-2.5">
                <span className="text-sm font-semibold text-teal-950">Chats</span>
                <button type="button" onClick={() => setCampaignDialogOpen(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-dark)]">
                  <Megaphone className="h-3.5 w-3.5" /> New AI campaign
                </button>
              </div>
              <div className="shrink-0 space-y-2 border-b border-[var(--line)] p-2.5">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (phoneStartCandidate) void startChatFromSearch();
                  }}
                >
                  <input
                    className="input rounded-full py-2 text-sm"
                    placeholder="Search name or type a number to chat"
                    value={inboxQuery}
                    onChange={(e) => setInboxQuery(e.target.value)}
                  />
                </form>
                <div className="flex gap-1 rounded-lg bg-white p-1 ring-1 ring-teal-100" role="group" aria-label="Filter conversations">
                  {(["all", "inbound", "outbound"] as const).map((filter) => (
                    <button key={filter} type="button" aria-pressed={chatFilter === filter} onClick={() => setChatFilter(filter)} className={`flex-1 rounded-md px-2 py-1.5 text-xs font-semibold capitalize ${chatFilter === filter ? "bg-teal-100 text-teal-950" : "text-teal-700/70 hover:bg-teal-50"}`}>
                      {filter}
                    </button>
                  ))}
                </div>
                {phoneStartCandidate && (
                  <button
                    type="button"
                    disabled={startingChat || busy}
                    onClick={() => void startChatFromSearch()}
                    className="flex w-full items-center gap-2 rounded-xl bg-teal-50 px-3 py-2.5 text-left text-sm font-medium text-teal-900 ring-1 ring-teal-100 hover:bg-teal-100"
                  >
                    <MessageCirclePlus className="h-4 w-4 shrink-0 text-[var(--brand)]" />
                    <span className="min-w-0 truncate">
                      {startingChat ? "Starting…" : `Chat with ${phoneStartCandidate}`}
                    </span>
                  </button>
                )}
              </div>
              <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
                {filtered.length === 0 && !phoneStartCandidate && (
                  <div className="px-2 py-6">
                    <EmptyState
                      title={conversations.length === 0 ? "No conversations yet" : "No matches"}
                      description={
                        conversations.length === 0
                          ? "Type a phone number above (with country code) to start a chat, or wait for inbound messages."
                          : "Try another name or number, or switch the conversation filter."
                      }
                    />
                  </div>
                )}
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
                        setThreadMenuOpen(false);
                        setMessageMenuId(null);
                      }}
                      className={`flex w-full items-start gap-3 rounded-xl px-3 py-3 text-left transition ${
                        selected ? "bg-teal-50 ring-1 ring-teal-100" : "hover:bg-[#f0f5f4]"
                      }`}
                    >
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--brand)] text-xs font-bold text-white">
                        {initials(c.lead.name)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-medium text-teal-950">{c.lead.name}</span>
                          <span className="shrink-0 text-[10px] text-teal-700/60">
                            {last ? formatTime(last.createdAt) : ""}
                          </span>
                        </div>
                        <div className="mt-0.5 truncate text-xs text-teal-800/60">
                          {last?.content || c.lead.phone || "No messages"}
                        </div>
                        <div className="mt-1 flex items-center gap-1.5">
                          <span className="text-[10px] font-semibold text-[var(--brand)]">
                            {c.leadScore}
                          </span>
                          {c.status === "CLOSED" && (
                            <span className="rounded bg-teal-100 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800">
                              Closed
                            </span>
                          )}
                          {c.readyForConversion && (
                            <span className="text-[10px] font-semibold text-[var(--accent)]">
                              Ready
                            </span>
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
              {!connection?.connected &&
              connection?.embeddedSignup?.enabled &&
              connection.embeddedSignup.appId &&
              connection.embeddedSignup.configId ? (
                <div className="grid flex-1 place-items-center p-6">
                  <div className="max-w-sm rounded-2xl border border-[var(--line)] bg-white p-5 text-center shadow-sm">
                    <div className="font-display text-lg font-semibold text-teal-950">
                      Connect your WhatsApp Business
                    </div>
                    <p className="mt-2 text-sm text-teal-800/70">
                      Choose Cloud API onboarding for a new platform number, or Business App coexistence to keep using your existing WhatsApp Business app number.
                    </p>
                    <div className="mt-4 flex justify-center">
                      <WhatsAppEmbeddedSignupButton
                        appId={connection.embeddedSignup.appId}
                        configId={connection.embeddedSignup.configId}
                        graphVersion={connection.embeddedSignup.graphVersion}
                        disabled={busy}
                        className="rounded-md bg-[#1877f2] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#166fe5] disabled:opacity-60"
                        onError={(message) => {
                          if (message) setNotice(message);
                        }}
                        onConnected={(payload) => {
                          setNotice(payload.message || "WhatsApp connected.");
                          void load();
                        }}
                      />
                    </div>
                  </div>
                </div>
              ) : !active ? (
                <div className="grid flex-1 place-items-center text-sm text-teal-700/70">
                  Select a conversation
                </div>
              ) : (
                <>
                  <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--line)] bg-[#f0f5f4] px-4 py-2.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--brand)] text-xs font-bold text-white">
                        {initials(active.lead.name)}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-teal-950">{active.lead.name}</div>
                        <div className="truncate text-[11px] text-teal-700/70">
                          {active.lead.phone || "No phone"} · intent score{" "}
                          {lastScored?.leadScore ?? active.leadScore}/100
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {active.status === "CLOSED" && (
                        <span className="rounded-full bg-teal-100 px-2.5 py-1 text-[11px] font-semibold text-teal-800">
                          Closed
                        </span>
                      )}
                      {active.status === "AI_ACTIVE" ? (
                        <button
                          className="rounded-full bg-[var(--brand)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-dark)]"
                          disabled={busy}
                          onClick={() => action({ action: "takeover" })}
                        >
                          Takeover
                        </button>
                      ) : (
                        <button
                          className="rounded-full bg-[var(--brand)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-dark)]"
                          disabled={busy || active.status === "CLOSED"}
                          onClick={() => action({ action: "release_to_ai" })}
                        >
                          Release to AI
                        </button>
                      )}
                      <button
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--brand)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--brand)]"
                        onClick={() => setInsightsOpen(true)}
                      >
                        <PanelRight className="h-3.5 w-3.5" />
                        Insights
                      </button>
                      <div className="relative" ref={threadMenuRef}>
                        <button
                          type="button"
                          className="rounded-full p-1.5 text-teal-800 hover:bg-teal-100"
                          aria-label="Chat options"
                          disabled={busy}
                          onClick={() => setThreadMenuOpen((o) => !o)}
                        >
                          <MoreVertical className="h-4 w-4" />
                        </button>
                        {threadMenuOpen && (
                          <div className="absolute right-0 z-30 mt-1 w-48 overflow-hidden rounded-xl border border-[var(--line)] bg-white py-1 shadow-lg">
                            <button
                              type="button"
                              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-teal-950 hover:bg-teal-50"
                              disabled={busy || active.messages.length === 0}
                              onClick={() => void clearChat()}
                            >
                              <Eraser className="h-4 w-4 text-[var(--brand)]" />
                              Clear chat
                            </button>
                            <button
                              type="button"
                              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-[var(--accent)] hover:bg-orange-50"
                              disabled={busy}
                              onClick={() => void deleteChat()}
                            >
                              <Trash2 className="h-4 w-4" />
                              Delete chat
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div ref={chatScrollRef} className="min-h-0 flex-1 overflow-y-auto px-3 py-4 md:px-5">
                    <div className="flex min-h-full flex-col justify-end gap-1.5">
                      {active.messages.map((m) => {
                        const outbound = m.direction === "outbound";
                        const menuOpen = messageMenuId === m.id;
                        return (
                          <div
                            key={m.id}
                            className={`group flex ${outbound ? "justify-end" : "justify-start"}`}
                          >
                            <div
                              data-message-menu
                              className={`relative max-w-[min(85%,28rem)] px-3 py-2 text-sm shadow-sm ${
                                outbound
                                  ? "rounded-xl rounded-br-md bg-[#cfe8e4] text-teal-950"
                                  : "rounded-xl rounded-bl-md bg-white text-teal-950"
                              }`}
                            >
                              <button
                                type="button"
                                className={`absolute top-1 rounded p-0.5 text-teal-700/50 opacity-0 hover:bg-black/5 hover:text-teal-900 group-hover:opacity-100 ${
                                  outbound ? "left-1" : "right-1"
                                } ${menuOpen ? "opacity-100" : ""}`}
                                aria-label="Message options"
                                disabled={busy}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setMessageMenuId((id) => (id === m.id ? null : m.id));
                                }}
                              >
                                <MoreVertical className="h-3.5 w-3.5" />
                              </button>
                              {menuOpen && (
                                <div
                                  className={`absolute z-20 mt-1 w-40 overflow-hidden rounded-lg border border-[var(--line)] bg-white py-1 shadow-lg ${
                                    outbound ? "left-0 top-6" : "right-0 top-6"
                                  }`}
                                >
                                  <button
                                    type="button"
                                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-[var(--accent)] hover:bg-orange-50"
                                    disabled={busy}
                                    onClick={() => void deleteMessage(m.id)}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    Delete for me
                                  </button>
                                </div>
                              )}
                              <div className="whitespace-pre-wrap break-words">{m.content}</div>
                              <div className="mt-1 flex justify-end gap-1.5 text-[10px] text-teal-700/55">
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
                      {connection?.mockMode && INTENT_PRESETS.map((p) => (
                        <button
                          key={p.label}
                          type="button"
                          disabled={busy || active.status === "CLOSED" || !connection?.connected}
                          className="rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-teal-800 ring-1 ring-teal-100 hover:bg-teal-50"
                          onClick={() =>
                            action({ action: "simulate_inbound", content: p.content })
                          }
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                    <form onSubmit={sendOwner} className="flex items-center gap-2 p-3 pt-2">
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
                    leadScoreDelta={
                      lastScored?.leadScoreDelta ?? persistedScoring?.leadScoreDelta ?? null
                    }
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
                    explanation={
                      lastScored?.explanation ?? persistedScoring?.explanation ?? null
                    }
                    signals={displaySignals}
                  />
                </>
              )}
            </div>
          </div>
        )}
      </div>
      {campaignDialogOpen && <WhatsAppCampaignDialog
        onClose={() => setCampaignDialogOpen(false)}
        onSent={(message) => { setNotice(message); void load(); }}
        connected={Boolean(connection?.connected)}
        displayNumber={cloudNumber}
      />}
    </div>
  );
}
