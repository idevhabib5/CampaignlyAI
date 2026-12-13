/**
 * FR-050 / FR-085 — idempotent Ready notify (one dashboard + email per lead).
 */

import { prisma } from "@/lib/db";

export async function notifyReadyIfNeeded(params: {
  userId: string;
  leadId: string;
  leadName: string;
  leadScore: number;
  intentLabel: string;
  readyForConversion: boolean;
}): Promise<boolean> {
  if (!params.readyForConversion) return false;

  const lead = await prisma.lead.findUnique({ where: { id: params.leadId } });
  if (!lead) return false;
  if (lead.doNotContact || lead.status === "CONVERTED" || lead.status === "DO_NOT_CONTACT") {
    return false;
  }
  if (lead.readyNotifiedAt) return false;

  await prisma.lead.update({
    where: { id: params.leadId },
    data: { readyNotifiedAt: new Date() },
  });

  await prisma.notification.create({
    data: {
      userId: params.userId,
      type: "conversion_ready",
      title: "Lead ready to convert",
      message: `${params.leadName} scored ${params.leadScore} with intent “${params.intentLabel}”. Take over in WhatsApp.`,
      href: "/dashboard/whatsapp",
    },
  });

  console.info(
    `[mock-email] Ready alert → owner for lead ${params.leadName} (score ${params.leadScore})`
  );

  return true;
}

/** Pure helper for tests: should we attempt notify? */
export function shouldNotifyReady(params: {
  readyForConversion: boolean;
  readyNotifiedAt: Date | string | null;
  doNotContact: boolean;
  leadStatus: string;
}): boolean {
  if (!params.readyForConversion) return false;
  if (params.doNotContact) return false;
  if (params.leadStatus === "CONVERTED" || params.leadStatus === "DO_NOT_CONTACT") return false;
  if (params.readyNotifiedAt) return false;
  return true;
}
