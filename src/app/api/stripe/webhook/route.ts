export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { getStripe, handleStripeEvent } from "@/lib/services/stripe";
import { jsonError, jsonOk } from "@/lib/api";

export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!secret) {
    return jsonError("Stripe webhook is not configured", 503);
  }

  const rawBody = await req.text();
  const signature = req.headers.get("stripe-signature");
  if (!signature) return jsonError("Missing stripe-signature", 400);

  let event;
  try {
    event = getStripe().webhooks.constructEvent(rawBody, signature, secret);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid signature";
    console.error("[stripe-webhook] signature", message);
    return jsonError("Invalid signature", 400);
  }

  try {
    await handleStripeEvent(event);
  } catch (err) {
    console.error("[stripe-webhook]", event.type, err);
    return jsonError("Webhook handler failed", 500);
  }

  return jsonOk({ received: true });
}
