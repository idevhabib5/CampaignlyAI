/**
 * FR-057 access matrix — gate write actions by subscription status.
 * Full credit ledger (FR-082) can plug in here later.
 */

import { prisma } from "@/lib/db";
import { AuthError } from "@/lib/auth";

export type EntitlementAction =
  | "generate_ad"
  | "deploy_campaign"
  | "send_whatsapp"
  | "upload_media"
  | "sync_leads";

const WRITE_ACTIONS: EntitlementAction[] = [
  "generate_ad",
  "deploy_campaign",
  "send_whatsapp",
  "upload_media",
  "sync_leads",
];

export type EntitlementResult = {
  ok: boolean;
  reason?: string;
  plan: string;
  status: string;
  readOnly: boolean;
};

export async function getEntitlement(userId: string): Promise<EntitlementResult> {
  const subscription = await prisma.subscription.findUnique({ where: { userId } });
  const plan = subscription?.plan || "TRIAL";
  const status = subscription?.status || "TRIALING";

  if (status === "PAST_DUE" || status === "CANCELED") {
    return {
      ok: false,
      reason: status === "PAST_DUE" ? "subscription_past_due" : "subscription_canceled",
      plan,
      status,
      readOnly: true,
    };
  }

  if (status === "TRIALING" && subscription?.trialEndsAt && subscription.trialEndsAt < new Date()) {
    return {
      ok: false,
      reason: "trial_ended",
      plan,
      status,
      readOnly: true,
    };
  }

  return { ok: true, plan, status, readOnly: false };
}

/** Throws AuthError(403) when the action is blocked. */
export async function requireEntitlement(userId: string, action: EntitlementAction) {
  const entitlement = await getEntitlement(userId);
  if (!WRITE_ACTIONS.includes(action)) return entitlement;
  if (entitlement.ok) return entitlement;
  throw new AuthError(
    `Action blocked (${entitlement.reason}). Billing is read-only until the subscription is active.`,
    403
  );
}
