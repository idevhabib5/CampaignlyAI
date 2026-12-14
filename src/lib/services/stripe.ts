/**
 * Stripe Subscription Billing — live Checkout + Customer Portal + webhooks.
 * Falls back to mock when USE_MOCK_STRIPE=true or STRIPE_SECRET_KEY is unset.
 */

import Stripe from "stripe";
import { prisma } from "@/lib/db";

export const PAID_PLANS = ["STARTER", "GROWTH", "PRO"] as const;
export type PaidPlan = (typeof PAID_PLANS)[number];

export function isMockStripe() {
  return process.env.USE_MOCK_STRIPE !== "false" || !process.env.STRIPE_SECRET_KEY?.trim();
}

export function isPaidPlan(plan: string): plan is PaidPlan {
  return (PAID_PLANS as readonly string[]).includes(plan);
}

let client: Stripe | null = null;

export function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) throw new Error("STRIPE_SECRET_KEY is not configured");
  if (!client) {
    client = new Stripe(key);
  }
  return client;
}

export function priceIdForPlan(plan: PaidPlan): string {
  const map: Record<PaidPlan, string | undefined> = {
    STARTER: process.env.STRIPE_PRICE_STARTER?.trim(),
    GROWTH: process.env.STRIPE_PRICE_GROWTH?.trim(),
    PRO: process.env.STRIPE_PRICE_PRO?.trim(),
  };
  const id = map[plan];
  if (!id) throw new Error(`Missing Stripe price for ${plan}`);
  return id;
}

export function planFromPriceId(priceId: string | null | undefined): PaidPlan | null {
  if (!priceId) return null;
  const map: Record<string, PaidPlan> = {};
  if (process.env.STRIPE_PRICE_STARTER) map[process.env.STRIPE_PRICE_STARTER] = "STARTER";
  if (process.env.STRIPE_PRICE_GROWTH) map[process.env.STRIPE_PRICE_GROWTH] = "GROWTH";
  if (process.env.STRIPE_PRICE_PRO) map[process.env.STRIPE_PRICE_PRO] = "PRO";
  return map[priceId] || null;
}

export function appBaseUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
}

/** Stripe Checkout look: cool-gray surface + Campaignly teal CTA / original logo. */
export const STRIPE_BRANDING = {
  background_color: "#F6F9FC",
  button_color: "#0f766e",
  border_style: "rounded" as const,
  display_name: "Campaignly.AI",
  font_family: "inter" as const,
};

function checkoutBranding(): Stripe.Checkout.SessionCreateParams.BrandingSettings {
  const iconUrl = `${appBaseUrl()}/brand/campaignly-icon.png`;
  return {
    ...STRIPE_BRANDING,
    icon: { type: "url", url: iconUrl },
  };
}

export type CheckoutResult = {
  mock: boolean;
  checkoutUrl: string;
  sessionId: string;
  plan: string;
};

export async function createCheckoutSession(userId: string, plan: string): Promise<CheckoutResult> {
  if (!isPaidPlan(plan)) {
    throw new Error("Choose Starter, Growth, or Pro");
  }

  if (isMockStripe()) {
    await delay(200);
    const sessionId = `cs_test_mock_${Date.now().toString(36)}`;
    return {
      mock: true,
      sessionId,
      plan,
      checkoutUrl: `/dashboard/billing?checkout=success&session_id=${sessionId}&plan=${plan}&user=${userId}`,
    };
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { subscription: true },
  });
  if (!user) throw new Error("User not found");

  const stripe = getStripe();
  let customerId = user.subscription?.stripeCustomerId || undefined;
  if (customerId?.startsWith("cus_mock_")) customerId = undefined;

  if (!customerId) {
    const customer = await stripe.customers.create({
      email: user.email,
      name: user.name,
      metadata: { campaignlyUserId: user.id },
    });
    customerId = customer.id;
    await prisma.subscription.upsert({
      where: { userId },
      create: {
        userId,
        plan: user.subscription?.plan || "TRIAL",
        status: user.subscription?.status || "TRIALING",
        stripeCustomerId: customerId,
      },
      update: { stripeCustomerId: customerId },
    });
  }

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: customerId,
    client_reference_id: user.id,
    success_url: `${appBaseUrl()}/dashboard/billing?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${appBaseUrl()}/dashboard/billing?checkout=cancelled`,
    line_items: [{ price: priceIdForPlan(plan), quantity: 1 }],
    allow_promotion_codes: true,
    billing_address_collection: "auto",
    branding_settings: checkoutBranding(),
    custom_text: {
      submit: {
        message: "Start your 14-day free trial. No charge today — cancel anytime before it ends.",
      },
      after_submit: {
        message: "Manage billing, update your card, or cancel from Dashboard → Billing.",
      },
    },
    subscription_data: {
      trial_period_days: 14,
      metadata: { campaignlyUserId: user.id, plan },
    },
    metadata: { campaignlyUserId: user.id, plan },
  });

  if (!session.url) throw new Error("Stripe did not return a checkout URL");

  return {
    mock: false,
    sessionId: session.id,
    plan,
    checkoutUrl: session.url,
  };
}

export async function createBillingPortalSession(userId: string) {
  if (isMockStripe()) {
    await delay(200);
    return { mock: true as const, url: `/dashboard/billing?portal=1&user=${userId}` };
  }

  const sub = await prisma.subscription.findUnique({ where: { userId } });
  const customerId = sub?.stripeCustomerId;
  if (!customerId || customerId.startsWith("cus_mock_")) {
    throw new Error("No Stripe customer yet — choose a plan first");
  }

  const portal = await getStripe().billingPortal.sessions.create({
    customer: customerId,
    return_url: `${appBaseUrl()}/dashboard/billing`,
  });
  return { mock: false as const, url: portal.url };
}

export function applyMockWebhook(plan: string) {
  const trialEndsAt =
    plan === "TRIAL" ? new Date(Date.now() + 14 * 24 * 60 * 60 * 1000) : null;
  return {
    plan,
    status: plan === "TRIAL" ? "TRIALING" : "ACTIVE",
    stripeCustomerId: `cus_mock_${Date.now().toString(36)}`,
    stripeSubscriptionId: `sub_mock_${Date.now().toString(36)}`,
    currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    trialEndsAt,
  };
}

function unixToDate(unix?: number | null) {
  if (!unix) return null;
  return new Date(unix * 1000);
}

function mapStripeStatus(status: Stripe.Subscription.Status | string | null | undefined) {
  switch (status) {
    case "trialing":
      return { status: "TRIALING" as const };
    case "active":
      return { status: "ACTIVE" as const };
    case "past_due":
    case "unpaid":
    case "incomplete":
      return { status: "PAST_DUE" as const };
    case "canceled":
    case "incomplete_expired":
    case "paused":
      return { status: "CANCELED" as const };
    default:
      return { status: "ACTIVE" as const };
  }
}

export async function applyStripeSubscription(
  stripeSub: Stripe.Subscription,
  fallbackUserId?: string
) {
  const userId =
    stripeSub.metadata?.campaignlyUserId ||
    fallbackUserId ||
    (await lookupUserIdByCustomer(typeof stripeSub.customer === "string" ? stripeSub.customer : stripeSub.customer?.id));
  if (!userId) {
    console.error("[stripe] subscription without campaignly user", stripeSub.id);
    return null;
  }

  const priceId = stripeSub.items.data[0]?.price?.id;
  const plan =
    (stripeSub.metadata?.plan as PaidPlan | undefined) ||
    planFromPriceId(priceId) ||
    "STARTER";
  const mapped = mapStripeStatus(stripeSub.status);
  const customerId = typeof stripeSub.customer === "string" ? stripeSub.customer : stripeSub.customer?.id;

  const periodEnd = unixToDate(stripeSub.items.data[0]?.current_period_end) || null;

  const data = {
    plan,
    status: mapped.status,
    stripeCustomerId: customerId || undefined,
    stripeSubscriptionId: stripeSub.id,
    currentPeriodEnd: periodEnd,
    trialEndsAt: unixToDate(stripeSub.trial_end),
  };

  const subscription = await prisma.subscription.upsert({
    where: { userId },
    create: { userId, ...data },
    update: data,
  });

  await prisma.notification.create({
    data: {
      userId,
      type: "billing",
      title: "Subscription updated",
      message: `Your plan is now ${plan} (${mapped.status}).`,
      href: "/dashboard/billing",
    },
  });

  return subscription;
}

async function lookupUserIdByCustomer(customerId?: string | null) {
  if (!customerId) return null;
  const sub = await prisma.subscription.findFirst({
    where: { stripeCustomerId: customerId },
    select: { userId: true },
  });
  return sub?.userId || null;
}

export async function handleStripeEvent(event: Stripe.Event) {
  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      const userId = session.client_reference_id || session.metadata?.campaignlyUserId || undefined;
      const subId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
      if (!subId) break;
      const stripeSub = await getStripe().subscriptions.retrieve(subId);
      if (userId && !stripeSub.metadata?.campaignlyUserId) {
        await getStripe().subscriptions.update(subId, {
          metadata: { campaignlyUserId: userId, plan: session.metadata?.plan || "" },
        });
      }
      await applyStripeSubscription(stripeSub, userId);
      break;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      await applyStripeSubscription(event.data.object as Stripe.Subscription);
      break;
    }
    case "invoice.paid":
    case "invoice.payment_failed": {
      const invoice = event.data.object as Stripe.Invoice;
      const parent = invoice.parent;
      const subRef = parent?.subscription_details?.subscription;
      const subId = typeof subRef === "string" ? subRef : subRef?.id;
      if (!subId) break;
      const stripeSub = await getStripe().subscriptions.retrieve(subId);
      await applyStripeSubscription(stripeSub);
      break;
    }
    default:
      break;
  }
}

function delay(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
