import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number, currency: "AUD" | "USD" = "AUD") {
  return new Intl.NumberFormat(currency === "AUD" ? "en-AU" : "en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatNumber(n: number) {
  return new Intl.NumberFormat("en-AU").format(n);
}

export function parseJson<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export const INDUSTRIES = [
  "Fitness",
  "Ecommerce",
  "Restaurants",
  "Beauty",
  "Real Estate",
  "Coaching",
  "Healthcare",
  "Education",
  "Local Services",
  "Other",
] as const;

export const BRAND_TONES = [
  { value: "professional", label: "Professional" },
  { value: "energetic", label: "Energetic" },
  { value: "friendly", label: "Friendly" },
  { value: "luxury", label: "Luxury" },
  { value: "bold", label: "Bold" },
] as const;

export const COMMUNICATION_STYLES = [
  { value: "friendly", label: "Friendly & approachable" },
  { value: "expert", label: "Expert & authoritative" },
  { value: "casual", label: "Casual & conversational" },
  { value: "inspirational", label: "Inspirational" },
] as const;

export const BRAND_FONTS = [
  { value: "system", label: "System default" },
  { value: "display", label: "Display / bold headlines" },
  { value: "serif", label: "Serif / editorial" },
  { value: "rounded", label: "Rounded / friendly" },
  { value: "mono", label: "Mono / technical" },
] as const;

/** FR-058 / FR-083 — AUD GST-inclusive catalogue (Growth replaces Agency). */
export const PLANS = [
  {
    id: "TRIAL",
    name: "Free Trial",
    price: 0,
    annualPrice: 0,
    period: "14 days",
    currency: "AUD" as const,
    features: [
      "Card-backed 14-day trial",
      "3 AI ad generations",
      "1 active campaign",
      "Lead inbox + WhatsApp (limited)",
    ],
  },
  {
    id: "STARTER",
    name: "Starter",
    price: 49,
    annualPrice: 490,
    period: "month",
    currency: "AUD" as const,
    features: [
      "20 AI ad generations / mo",
      "5 active campaigns",
      "Lead management",
      "WhatsApp nurturing",
      "Performance sync",
    ],
  },
  {
    id: "GROWTH",
    name: "Growth",
    price: 129,
    annualPrice: 1290,
    period: "month",
    currency: "AUD" as const,
    popular: true,
    features: [
      "Unlimited AI ad generations",
      "Unlimited campaigns",
      "Advanced lead scoring",
      "Priority WhatsApp agent",
      "Media editing tools",
      "RAG-enhanced creatives",
    ],
  },
  {
    id: "PRO",
    name: "Pro",
    price: 249,
    annualPrice: 2490,
    period: "month",
    currency: "AUD" as const,
    features: [
      "Everything in Growth",
      "Higher usage limits",
      "Priority support",
      "Admin analytics access",
      "Custom brand templates",
    ],
  },
] as const;
