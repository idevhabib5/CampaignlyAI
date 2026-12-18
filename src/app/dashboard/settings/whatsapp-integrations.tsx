"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { StatusBadge } from "@/components/ui";
import { WhatsAppEmbeddedSignupButton } from "@/components/whatsapp/embedded-signup";

type Connection = {
  connected: boolean;
  status: string;
  phoneNumberId: string | null;
  displayNumber: string | null;
  wabaId: string | null;
  tokenPreview: string | null;
  templatesReady: boolean;
  followupTemplate?: string | null;
  webhookSecretConfigured?: boolean;
  mockMode: boolean;
  liveCloud?: boolean;
  connectedVia?: string | null;
  embeddedSignup?: {
    enabled: boolean;
    appId: string | null;
    configId: string | null;
    graphVersion: string;
  };
};

export function WhatsAppIntegrationsCard() {
  const [connection, setConnection] = useState<Connection | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function refresh() {
    const res = await fetch("/api/whatsapp");
    const data = await res.json();
    setConnection(data.connection);
  }

  useEffect(() => {
    refresh();
  }, []);

  async function run(action: "connect" | "disconnect") {
    if (action === "disconnect") {
      const ok = window.confirm(
        "Disconnect WhatsApp Cloud? Queued nurture jobs will be held until you reconnect."
      );
      if (!ok) return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Action failed");
      setConnection(data.connection);
      setMessage(
        action === "disconnect"
          ? data.message || "WhatsApp disconnected."
          : data.message || "WhatsApp connected."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  const connected = connection?.status === "CONNECTED";

  return (
    <div className="card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-teal-950">Integrations · WhatsApp</h2>
          <p className="mt-1 text-xs text-slate-500">
            Connect with a new Cloud API number or keep using your WhatsApp Business app number with coexistence. Demo mode uses the shared mock inbox.
          </p>
        </div>
        <StatusBadge status={connection?.status || "DISCONNECTED"} />
      </div>

      <dl className="mt-4 space-y-2 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500">Display number</dt>
          <dd className="font-medium">{connection?.displayNumber || "—"}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500">Phone number ID</dt>
          <dd className="font-mono text-xs text-slate-600">
            {connection?.phoneNumberId || "—"}
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500">Follow-up template</dt>
          <dd className="font-medium">
            {connection?.followupTemplate || "none (24h text only)"}
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500">Templates ready</dt>
          <dd className="font-medium">
            {connection?.templatesReady ? "Yes" : "No"}
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500">Webhook secret</dt>
          <dd className="font-medium">
            {connection?.webhookSecretConfigured ? "Configured" : "Missing"}
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500">Token</dt>
          <dd className="font-mono text-xs text-slate-600">
            {connection?.tokenPreview || "none"}
          </dd>
        </div>
      </dl>

      {message && (
        <div className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">{message}</div>
      )}
      {error && <div className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>}

      <div className="mt-4 flex flex-wrap gap-2">
        {!connected &&
        connection?.embeddedSignup?.enabled &&
        connection.embeddedSignup.appId &&
        connection.embeddedSignup.configId ? (
          <WhatsAppEmbeddedSignupButton
            appId={connection.embeddedSignup.appId}
            configId={connection.embeddedSignup.configId}
            graphVersion={connection.embeddedSignup.graphVersion}
            disabled={busy}
            className="rounded-md bg-[#1877f2] px-4 py-2 text-sm font-bold text-white hover:bg-[#166fe5] disabled:opacity-60"
            onError={(msg) => setError(msg)}
            onConnected={(payload) => {
              setMessage(payload.message || "WhatsApp connected.");
              void refresh();
            }}
          />
        ) : !connected ? (
          <button className="btn-primary" disabled={busy} onClick={() => run("connect")}>
            Connect WhatsApp
          </button>
        ) : (
          <button className="btn-ghost text-red-700" disabled={busy} onClick={() => run("disconnect")}>
            Disconnect
          </button>
        )}
        <Link href="/dashboard/whatsapp" className="btn-secondary">
          Open WhatsApp inbox
        </Link>
      </div>

      <p className="mt-3 text-xs text-amber-800">
        {connection?.mockMode !== false
          ? "USE_MOCK_WHATSAPP=true — Cloud sends are simulated."
          : connection?.embeddedSignup?.enabled
            ? "Live mode — each workspace connects its own WhatsApp number with Facebook Login."
            : "Live Graph mode — requires WHATSAPP_TOKEN and phone number ID."}
      </p>
    </div>
  );
}
