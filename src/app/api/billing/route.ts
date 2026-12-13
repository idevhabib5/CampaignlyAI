export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";
import {
  applyMockWebhook,
  createBillingPortalSession,
  createCheckoutSession,
  getStripe,
  handleStripeEvent,
  isMockStripe,
  isPaidPlan,
} from "@/lib/services/stripe";
import type Stripe from "stripe";

export async function GET() {
  try {
    const session = await requireSession();
    const subscription = await prisma.subscription.findUnique({ where: { userId: session.id } });
    return jsonOk({
      subscription,
      mock: isMockStripe(),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

const schema = z.object({
  action: z.enum(["checkout", "portal", "complete_checkout", "sync_checkout"]),
  plan: z.string().optional(),
  sessionId: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const session = await requireSession();
    const data = schema.parse(await req.json());

    if (data.action === "checkout") {
      const plan = data.plan || "STARTER";
      if (!isPaidPlan(plan)) return jsonError("Choose Starter, Growth, or Pro", 400);
      const checkout = await createCheckoutSession(session.id, plan);
      return jsonOk({ checkout });
    }

    if (data.action === "portal") {
      const portal = await createBillingPortalSession(session.id);
      return jsonOk({ portal });
    }

    if (data.action === "sync_checkout") {
      if (isMockStripe()) {
        return jsonError("Live Stripe is not configured", 400);
      }
      const sessionId = data.sessionId;
      if (!sessionId) return jsonError("sessionId required", 400);
      const checkout = await getStripe().checkout.sessions.retrieve(sessionId);
      if (checkout.client_reference_id && checkout.client_reference_id !== session.id) {
        return jsonError("Checkout session does not belong to this account", 403);
      }
      const fakeEvent = {
        id: `evt_sync_${sessionId}`,
        object: "event",
        type: "checkout.session.completed",
        data: { object: checkout },
      } as unknown as Stripe.Event;
      await handleStripeEvent(fakeEvent);
      const subscription = await prisma.subscription.findUnique({
        where: { userId: session.id },
      });
      return jsonOk({ subscription });
    }

    // complete_checkout — mock webhook handler only
    if (!isMockStripe()) {
      return jsonError("Use Stripe Checkout; mock complete_checkout is disabled", 400);
    }
    const plan = data.plan || "STARTER";
    const applied = applyMockWebhook(plan);
    const subscription = await prisma.subscription.upsert({
      where: { userId: session.id },
      create: { userId: session.id, ...applied },
      update: applied,
    });

    await prisma.notification.create({
      data: {
        userId: session.id,
        type: "billing",
        title: "Subscription updated",
        message: `Your plan is now ${plan} (${applied.status}).`,
        href: "/dashboard/billing",
      },
    });

    return jsonOk({ subscription });
  } catch (error) {
    return handleApiError(error);
  }
}
