import Link from "next/link";
import { MarketingFooter, MarketingNav } from "@/components/marketing-shell";
import { PLANS } from "@/lib/utils";

export default function PricingPage() {
  const publicPlans = PLANS.filter((p) => p.id !== "TRIAL" || true);

  return (
    <div className="min-h-screen bg-hero-mesh">
      <MarketingNav />
      <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
        <h1 className="font-display text-4xl font-semibold text-teal-950">Pricing</h1>
        <p className="mt-2 max-w-2xl text-slate-600">
          AUD prices include GST. Card-backed 14-day trial, then Starter, Growth, or Pro. Annual =
          10× monthly.
        </p>
        <div className="mt-10 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {publicPlans.map((plan) => (
            <div
              key={plan.id}
              className={`card flex flex-col p-6 ${"popular" in plan && plan.popular ? "ring-2 ring-teal-700" : ""}`}
            >
              <div className="font-semibold text-teal-950">{plan.name}</div>
              <div className="mt-2 font-display text-3xl font-semibold">
                {plan.price === 0 ? "Free" : `A$${plan.price}`}
              </div>
              <div className="text-sm text-slate-500">
                {plan.price === 0
                  ? plan.period
                  : `per ${plan.period} · A$${plan.annualPrice}/yr`}
              </div>
              <ul className="mt-4 flex-1 space-y-2 text-sm text-slate-600">
                {plan.features.map((f) => (
                  <li key={f}>• {f}</li>
                ))}
              </ul>
              <Link href="/login" className="btn-primary mt-6 text-center">
                {plan.id === "TRIAL" ? "Start trial" : "Get started"}
              </Link>
            </div>
          ))}
        </div>
      </div>
      <MarketingFooter />
    </div>
  );
}
