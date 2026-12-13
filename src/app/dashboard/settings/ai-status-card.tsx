"use client";

import { useEffect, useState } from "react";
import { StatusBadge } from "@/components/ui";

type HealthPayload = {
  config?: {
    mock: boolean;
    live: boolean;
    geminiConfigured: boolean;
    groqConfigured: boolean;
    geminiModel: string;
    groqModel: string;
  };
  providers?: {
    gemini: { configured: boolean; ok: boolean; model?: string; error?: string };
    groq: { configured: boolean; ok: boolean; model?: string; error?: string };
  };
};

export function AiStatusCard({ initialLive }: { initialLive: boolean }) {
  const [data, setData] = useState<HealthPayload | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function load(probe: boolean) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/ai/health${probe ? "?probe=1" : ""}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load AI status");
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void load(false);
  }, []);

  const live = data?.config?.live ?? initialLive;
  const geminiOk = data?.providers?.gemini?.ok;
  const groqOk = data?.providers?.groq?.ok;

  return (
    <div className="card p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold text-teal-950">AI providers</h2>
        <StatusBadge status={live ? "CONNECTED" : "DISCONNECTED"} />
      </div>
      <p className="mt-2 text-sm text-slate-600">
        Gemini primary, Groq fallback. Used for onboarding tips, ad generation, diagnostics, and
        WhatsApp replies.
      </p>
      <dl className="mt-4 space-y-2 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500">Mode</dt>
          <dd className="font-medium">{data?.config?.mock ? "Mock" : "Live"}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500">Gemini</dt>
          <dd className="font-medium">
            {data?.config?.geminiConfigured ? data.config.geminiModel : "Not configured"}
            {geminiOk === true && " · OK"}
            {geminiOk === false && " · Failed"}
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500">Groq</dt>
          <dd className="font-medium">
            {data?.config?.groqConfigured ? data.config.groqModel : "Not configured"}
            {groqOk === true && " · OK"}
            {groqOk === false && " · Failed"}
          </dd>
        </div>
      </dl>
      {error && <div className="mt-3 text-sm text-red-700">{error}</div>}
      {data?.providers?.gemini?.error && (
        <div className="mt-2 text-xs text-amber-700">Gemini: {data.providers.gemini.error}</div>
      )}
      {data?.providers?.groq?.error && (
        <div className="mt-2 text-xs text-amber-700">Groq: {data.providers.groq.error}</div>
      )}
      <button
        type="button"
        className="btn-secondary mt-4 w-full"
        disabled={busy}
        onClick={() => void load(true)}
      >
        {busy ? "Checking…" : "Probe providers"}
      </button>
    </div>
  );
}
