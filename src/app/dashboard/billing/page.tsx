"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { PLANS } from "@/lib/utils";

type Subscription = {
  plan: string;
  status: string;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  stripeCustomerId: string | null;
};

function BillingClient() {
  const searchParams = useSearchParams();
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [mock, setMock] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function load() {
    const res = await fetch("/api/billing");
    const data = await res.json();
    setSubscription(data.subscription);
    setMock(Boolean(data.mock));
  }

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    const checkout = searchParams.get("checkout");
    const sessionId = searchParams.get("session_id");
    const plan = searchParams.get("plan");

    if (checkout === "cancelled") {
      setMessage("Checkout cancelled.");
      return;
    }

    if (checkout === "success") {
      (async () => {
        setBusy(true);
        setError("");
        try {
          if (sessionId) {
            const res = await fetch("/api/billing", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "sync_checkout", sessionId }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Could not confirm checkout");
            setMessage("Checkout complete. Your subscription will show as trialing or active.");
          } else if (plan) {
            await fetch("/api/billing", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "complete_checkout", plan }),
            });
            setMessage(`Checkout completed for ${plan}.`);
          }
          await load();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Checkout confirm failed");
        } finally {
          setBusy(false);
        }
      })();
    }
  }, [searchParams]);

  async function checkout(plan: string) {
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const res = await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "checkout", plan }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Checkout failed");
      window.location.href = data.checkout.checkoutUrl;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout failed");
      setBusy(false);
    }
  }

  async function portal() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "portal" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Portal failed");
      window.location.href = data.portal.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Portal failed");
      setBusy(false);
    }
  }

  const paidPlans = PLANS.filter((p) => p.id !== "TRIAL");

  return (
    <div>
      <PageHeader
        title="Billing & subscriptions"
        description={
          mock
            ? "Stripe is in mock mode. Set USE_MOCK_STRIPE=false and Stripe keys for live checkout."
            : "Card-backed 14-day trial via Stripe Checkout. Manage cards and cancel in the billing portal."
        }
        actions={
          <button className="btn-secondary" disabled={busy} onClick={() => void portal()}>
            Billing portal
          </button>
        }
      />

      {message && (
        <div className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{message}</div>
      )}
      {error && <div className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

      <div className="card mb-6 overflow-hidden">
        <div className="bg-[var(--brand)] px-5 py-4 text-white">
          <div className="text-xs font-semibold uppercase tracking-wide text-white/70">Current plan</div>
          <div className="mt-1 font-display text-3xl font-semibold">{subscription?.plan || "—"}</div>
        </div>
        <div className="px-5 py-4 text-sm text-slate-600">
          Status: {subscription?.status || "none"}
          {subscription?.currentPeriodEnd &&
            ` · renews ${new Date(subscription.currentPeriodEnd).toLocaleDateString()}`}
          {subscription?.trialEndsAt &&
            ` · trial ends ${new Date(subscription.trialEndsAt).toLocaleDateString()}`}
          {subscription?.stripeCustomerId && (
            <div className="mt-2 text-xs text-slate-500">Stripe customer: {subscription.stripeCustomerId}</div>
          )}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {paidPlans.map((plan) => {
          const popular = "popular" in plan && Boolean(plan.popular);
          const current = subscription?.plan === plan.id;
          return (
            <div
              key={plan.id}
              className={`card relative flex flex-col overflow-hidden p-5 ${
                popular ? "ring-2 ring-[var(--brand)]" : ""
              }`}
            >
              {popular && (
                <div className="absolute right-3 top-3 rounded-full bg-[var(--accent)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                  Popular
                </div>
              )}
              <div className="font-semibold text-teal-950">{plan.name}</div>
              <div className="mt-2 font-display text-3xl font-semibold text-teal-950">
                A${plan.price}
                <span className="text-sm font-sans font-normal text-slate-500">/{plan.period}</span>
              </div>
              {"annualPrice" in plan && plan.annualPrice > 0 && (
                <div className="text-xs text-slate-500">or A${plan.annualPrice}/year (incl. GST)</div>
              )}
              <p className="mt-2 text-xs font-medium text-teal-800">14 days free · card required · cancel anytime</p>
              <ul className="mt-4 flex-1 space-y-2 text-sm text-slate-600">
                {plan.features.map((f) => (
                  <li key={f}>• {f}</li>
                ))}
              </ul>
              <button
                className={current ? "btn-secondary mt-5 w-full" : "btn-primary mt-5 w-full"}
                disabled={busy || current}
                onClick={() => void checkout(plan.id)}
              >
                {current ? "Current plan" : "Start 14-day trial"}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function BillingPage() {
  return (
    <Suspense fallback={<div className="text-sm text-slate-500">Loading billing...</div>}>
      <BillingClient />
    </Suspense>
  );
}
