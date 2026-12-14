"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { MarketingNav } from "@/components/marketing-shell";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [devResetLink, setDevResetLink] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");
    setDevResetLink(null);
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "request_password_reset", email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed");
      setMessage(data.message || "If an account exists for that email, we sent a reset link.");
      // Only present when API explicitly allows local-dev fallback
      if (typeof data.resetLink === "string" && data.resetLink) {
        setDevResetLink(data.resetLink);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-hero-mesh">
      <MarketingNav />
      <div className="mx-auto max-w-md px-4 py-16">
        <h1 className="font-display text-3xl font-semibold text-teal-950">Reset password</h1>
        <p className="mt-2 text-sm text-slate-600">
          Enter your account email and we will send a one-time reset link.
        </p>
        <form onSubmit={onSubmit} className="card mt-8 space-y-4 p-6">
          {error && <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
          {message && (
            <div className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{message}</div>
          )}
          <div>
            <label className="label" htmlFor="email">
              Email
            </label>
            <input
              id="email"
              className="input"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <button className="btn-primary w-full" disabled={loading}>
            {loading ? "Sending..." : "Send reset link"}
          </button>
          {devResetLink && (
            <div className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
              <div className="font-semibold">Local development only</div>
              <p className="mt-1">Email delivery fallback link:</p>
              <a href={devResetLink} className="mt-2 block break-all font-medium text-teal-800 underline">
                {devResetLink}
              </a>
            </div>
          )}
        </form>
        <p className="mt-4 text-center text-sm text-slate-600">
          <Link href="/login" className="font-semibold text-teal-700">
            Back to sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
