/**
 * FR-044 / FR-047 eligibility gates (pure + DB loader).
 */

import { prisma } from "@/lib/db";
import { getFollowupTemplateName, isLiveWhatsAppCloudEnabled } from "../cloud";
import type { EligibilityResult, EligibilitySnapshot } from "./types";

function asTime(value: Date | string | null | undefined): number | null {
  if (!value) return null;
  const t = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isFinite(t) ? t : null;
}

/** Pure eligibility evaluation — unit-testable without Prisma. */
export function evaluateEligibility(snap: EligibilitySnapshot): EligibilityResult {
  const now = snap.now || new Date();

  if (!snap.connectionStatus || snap.connectionStatus !== "CONNECTED") {
    return { ok: false, reason: "whatsapp_not_connected", useTemplate: false, windowOpen: false };
  }

  const subStatus = snap.subscriptionStatus || "TRIALING";
  if (subStatus === "PAST_DUE" || subStatus === "CANCELED") {
    return { ok: false, reason: "entitlement_blocked", useTemplate: false, windowOpen: false };
  }

  if (snap.leadDoNotContact || snap.leadStatus === "DO_NOT_CONTACT") {
    return { ok: false, reason: "do_not_contact", useTemplate: false, windowOpen: false };
  }

  if (!snap.leadOptIn || snap.conversationOptOutAt) {
    return { ok: false, reason: "opt_out", useTemplate: false, windowOpen: false };
  }

  if (snap.conversationStatus === "MANUAL") {
    return { ok: false, reason: "owner_takeover", useTemplate: false, windowOpen: false };
  }

  if (snap.conversationStatus === "CLOSED") {
    return { ok: false, reason: "conversation_closed", useTemplate: false, windowOpen: false };
  }

  const expires = asTime(snap.serviceWindowExpiresAt);
  const windowOpen = !!expires && expires > now.getTime();
  const useTemplate = !windowOpen;

  if (useTemplate && snap.liveCloud && !snap.templatesConfigured) {
    return {
      ok: false,
      reason: "template_not_configured",
      useTemplate: true,
      windowOpen: false,
    };
  }

  return { ok: true, useTemplate, windowOpen };
}

/** FR-044 / FR-047 gates before outbound send (DB-backed). */
export async function eligibilityCheck(params: {
  userId: string;
  leadId: string;
  conversationId: string;
}): Promise<EligibilityResult> {
  const [connection, lead, conversation, subscription] = await Promise.all([
    prisma.whatsAppConnection.findUnique({ where: { userId: params.userId } }),
    prisma.lead.findFirst({ where: { id: params.leadId, userId: params.userId } }),
    prisma.whatsAppConversation.findFirst({
      where: { id: params.conversationId, userId: params.userId },
    }),
    prisma.subscription.findUnique({ where: { userId: params.userId } }),
  ]);

  if (!lead || !conversation) {
    return { ok: false, reason: "lead_or_conversation_missing", useTemplate: false, windowOpen: false };
  }

  return evaluateEligibility({
    connectionStatus: connection?.status ?? null,
    subscriptionStatus: subscription?.status ?? null,
    leadDoNotContact: lead.doNotContact,
    leadStatus: lead.status,
    leadOptIn: lead.optIn,
    conversationOptOutAt: conversation.optOutAt,
    conversationStatus: conversation.status,
    serviceWindowExpiresAt: conversation.serviceWindowExpiresAt,
    templatesConfigured: Boolean(getFollowupTemplateName()),
    liveCloud: isLiveWhatsAppCloudEnabled(),
  });
}
