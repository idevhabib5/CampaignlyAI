"use client";

import { useEffect, useRef, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { PLANS } from "@/lib/utils";
import styles from "./pricing-cards.module.css";

const pricingPlans = PLANS.filter((plan) =>
  ["STARTER", "GROWTH", "PRO"].includes(plan.id),
);

export default function PricingCards({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const section = root.current!;
    const grid = section.querySelector<HTMLElement>("[data-grid]")!;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const desktop = matchMedia("(min-width: 768px)");
    if (
      reduced.matches ||
      !("IntersectionObserver" in window) ||
      section.matches(":focus-within")
    )
      return;
    const targets = desktop.matches
      ? [grid]
      : Array.from(section.querySelectorAll<HTMLElement>("[data-reveal]"));
    const active = new Set<Element>();
    const started = new Set<Element>();
    function sync() {
      for (const target of targets) {
        target.dataset.play = String(active.has(target) && !document.hidden);
      }
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.intersectionRatio >= 0.25) started.add(entry.target);
          if (entry.isIntersecting && started.has(entry.target))
            active.add(entry.target);
          else active.delete(entry.target);
        }
        sync();
      },
      { threshold: [0, 0.25] },
    );
    function finish() {
      observer.disconnect();
      delete section.dataset.motion;
      for (const target of targets) delete target.dataset.play;
      section.removeEventListener("focusin", finish);
      reduced.removeEventListener("change", finish);
      desktop.removeEventListener("change", finish);
      document.removeEventListener("visibilitychange", sync);
    }
    section.dataset.motion = desktop.matches ? "deck" : "stack";
    targets.forEach((target) => observer.observe(target));
    section.addEventListener("focusin", finish);
    reduced.addEventListener("change", finish);
    desktop.addEventListener("change", finish);
    document.addEventListener("visibilitychange", sync);
    return finish;
  }, []);
  return (
    <div ref={root}>
      <div data-reveal className={styles.heading}>
        {children}
      </div>
      <div className={styles.grid} data-grid>
        {pricingPlans.map((plan) => {
          const popular = "popular" in plan && plan.popular;
          return (
            <div key={plan.id} data-reveal className={styles.slot}>
              <div className={styles.card} data-featured={popular}>
                {popular && <span className={styles.badge}>Recommended</span>}
                <h3 className="font-semibold text-teal-950">{plan.name}</h3>
                <div className="mt-3 font-display text-4xl font-semibold text-teal-950">
                  A${plan.price}
                  <span className="text-base font-sans font-normal text-slate-500">
                    /{plan.period}
                  </span>
                </div>
                {"annualPrice" in plan && plan.annualPrice > 0 && (
                  <div className="mt-1 text-xs text-slate-500">
                    or A${plan.annualPrice}/year (incl. GST)
                  </div>
                )}
                <ul className="mt-6 flex-1 space-y-3 text-sm text-slate-600">
                  {plan.features.map((f) => (
                    <li key={f} className="flex gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
                      <span>
                        {f === "RAG-enhanced creatives"
                          ? "Research-informed creative suggestions"
                          : f === "WhatsApp nurturing"
                            ? "WhatsApp follow-ups"
                            : f === "Performance sync"
                              ? "Campaign performance insights"
                              : f}
                      </span>
                    </li>
                  ))}
                </ul>

                <Link
                  href="/register"
                  className={
                    "btn-primary mt-8 w-full rounded-full " + styles.trial
                  }
                >
                  Start free trial <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
