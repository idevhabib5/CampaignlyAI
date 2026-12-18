/**
 * WhatsApp nurturing engine pipeline entrypoints (M06).
 * processInboundForConversation — inbound → classify → score → reply/schedule
 * runNurtureTick — due jobs with eligibility recheck + max attempts
 */

import { prisma } from "@/lib/db";
import { generateGroundedWhatsAppReply } from "@/lib/services/ai";
import {
  getFollowupTemplateLanguage,
  getFollowupTemplateName,
  isLiveWhatsAppCloudEnabled,
  sendCloudTemplate,
  sendCloudText,
} from "../cloud";
import { resolveWhatsAppCredentialsForConversation } from "../credentials";
import { eligibilityCheck } from "./eligibility";
import { notifyReadyIfNeeded } from "./notify-ready";
import { DEMO_INBOUND_SAMPLES, scoreInboundMessage } from "./score";
import { MAX_NURTURE_ATTEMPTS, SERVICE_WINDOW_MS, type ScoreResult } from "./types";

export { DEMO_INBOUND_SAMPLES };

export async function groundedReply(params: {
  inbound: string;
  businessName: string;
  industry: string;
  services?: string | null;
  location?: string | null;
  brandTone?: string | null;
  fallback: string;
  ongoingConversation?: boolean;
}): Promise<{ content: string; source: "gemini" | "groq" | "mock"; model?: string }> {
  return generateGroundedWhatsAppReply(params);
}

export async function cancelQueuedJobsForConversation(conversationId: string, reason: string) {
  return prisma.nurtureJob.updateMany({
    where: { conversationId, status: "queued" },
    data: { status: "canceled", holdReason: reason, processedAt: new Date() },
  });
}

export async function countSentNurtureAttempts(conversationId: string): Promise<number> {
  return prisma.nurtureJob.count({
    where: { conversationId, status: "sent" },
  });
}

export async function enqueueNurtureJob(params: {
  userId: string;
  leadId: string;
  conversationId: string;
  delayHours: number;
  eventSuffix?: string;
}) {
  if (params.delayHours <= 0) return null;

  const sent = await countSentNurtureAttempts(params.conversationId);
  if (sent >= MAX_NURTURE_ATTEMPTS) {
    await prisma.nurtureJob.create({
      data: {
        userId: params.userId,
        leadId: params.leadId,
        conversationId: params.conversationId,
        eventKey: `nurture:${params.conversationId}:human_review:${Date.now()}`,
        dueAt: new Date(),
        status: "held",
        holdReason: "max_attempts_human_review",
        processedAt: new Date(),
      },
    }).catch(() => null);

    await prisma.notification.create({
      data: {
        userId: params.userId,
        type: "lead",
        title: "Follow-up limit reached",
        message: `Conversation hit ${MAX_NURTURE_ATTEMPTS} follow-ups — human review required.`,
        href: "/dashboard/whatsapp",
      },
    }).catch(() => undefined);

    return null;
  }

  const dueAt = new Date(Date.now() + params.delayHours * 60 * 60 * 1000);
  const bucket = Math.floor(dueAt.getTime() / (60 * 60 * 1000));
  const eventKey = `nurture:${params.conversationId}:${params.eventSuffix || "followup"}:${bucket}`;

  try {
    return await prisma.nurtureJob.create({
      data: {
        userId: params.userId,
        leadId: params.leadId,
        conversationId: params.conversationId,
        eventKey,
        dueAt,
        status: "queued",
      },
    });
  } catch {
    return prisma.nurtureJob.findUnique({ where: { eventKey } });
  }
}

export async function persistOutboundMessage(params: {
  conversationId: string;
  sender: "AI" | "OWNER" | "SYSTEM";
  content: string;
  toPhone: string;
  useTemplate: boolean;
  phoneNumberId?: string | null;
  accessToken?: string | null;
}) {
  const creds = await resolveWhatsAppCredentialsForConversation(params.conversationId);
  const phoneNumberId = params.phoneNumberId || creds.phoneNumberId || undefined;
  const accessToken = params.accessToken || creds.accessToken;
  const templateName = getFollowupTemplateName();
  let send;
  let storedContent = params.content;
  if (params.useTemplate) {
    // Never fall back to Meta's sample hello_world — that greets every time.
    // Outside the 24h window we only send an approved follow-up template.
    if (!templateName) {
      if (isLiveWhatsAppCloudEnabled()) {
        throw new Error("template_not_configured");
      }
      // Mock mode: store the real reply body (no hello_world Graph call).
      send = await sendCloudText({
        toPhone: params.toPhone,
        body: params.content,
        phoneNumberId,
        accessToken,
      });
    } else {
      send = await sendCloudTemplate({
        toPhone: params.toPhone,
        templateName,
        languageCode: getFollowupTemplateLanguage(),
        bodyParams: [params.content.slice(0, 120)],
        phoneNumberId,
        accessToken,
      });
      storedContent = `[template:${templateName}] ${params.content}`;
    }
  } else {
    send = await sendCloudText({
      toPhone: params.toPhone,
      body: params.content,
      phoneNumberId,
      accessToken,
    });
  }

  if (send.deliveryStatus === "failed") {
    throw new Error(send.errorMessage || "whatsapp_send_failed");
  }

  return prisma.whatsAppMessage.create({
    data: {
      conversationId: params.conversationId,
      direction: "outbound",
      sender: params.sender,
      content: storedContent,
      providerMessageId: send.providerMessageId,
      deliveryStatus: send.deliveryStatus,
    },
  });
}

function appendScoreHistory(
  previousBreakdown: string | null,
  scored: ScoreResult
): string {
  let history: Array<Record<string, unknown>> = [];
  try {
    const parsed = previousBreakdown ? JSON.parse(previousBreakdown) : {};
    if (Array.isArray(parsed.scoreHistory)) history = parsed.scoreHistory;
  } catch {
    history = [];
  }

  history.push({
    at: new Date().toISOString(),
    score: scored.leadScore,
    delta: scored.leadScoreDelta,
    intent: scored.intent,
    explanation: scored.explanation,
  });

  if (history.length > 40) history = history.slice(-40);

  return JSON.stringify({
    intentLabel: scored.intentLabel,
    sentimentScore: scored.sentimentScore,
    behavioralSignals: scored.behavioralSignals,
    scoringBreakdown: scored.scoringBreakdown,
    leadScoreDelta: scored.leadScoreDelta,
    followUpDelayHours: scored.followUpDelayHours,
    escalateToOwner: scored.escalateToOwner,
    explanation: scored.explanation,
    scoreHistory: history,
  });
}

/**
 * Primary inbound engine entrypoint (EV-07 → EV-10 → reply/schedule).
 * Alias: handleInboundScored.
 */
export async function processInboundForConversation(params: {
  userId: string;
  conversationId: string;
  inboundText: string;
  providerMessageId?: string;
  senderPhone?: string;
}) {
  const conversation = await prisma.whatsAppConversation.findFirst({
    where: { id: params.conversationId, userId: params.userId },
    include: {
      lead: true,
      messages: true,
      user: { include: { business: true } },
    },
  });
  if (!conversation) throw new Error("Conversation not found");

  if (params.providerMessageId) {
    const existing = await prisma.whatsAppMessage.findFirst({
      where: {
        providerMessageId: params.providerMessageId,
        conversation: { userId: params.userId },
      },
    });
    if (existing) {
      const refreshed = await prisma.whatsAppConversation.findFirst({
        where: { id: conversation.id },
        include: { lead: true, messages: { orderBy: { createdAt: "asc" } } },
      });
      return { conversation: refreshed!, scored: null as ScoreResult | null, deduped: true };
    }
  }

  await prisma.whatsAppMessage.create({
    data: {
      conversationId: conversation.id,
      direction: "inbound",
      sender: "LEAD",
      content: params.inboundText,
      providerMessageId: params.providerMessageId || null,
      deliveryStatus: "delivered",
    },
  });

  // Customer inbound opens the 24h free-form window — do this before reply
  // so we never send a template/hello on an already-open chat.
  const windowExpiresAt = new Date(Date.now() + SERVICE_WINDOW_MS);
  await prisma.whatsAppConversation.update({
    where: { id: conversation.id },
    data: {
      serviceWindowExpiresAt: windowExpiresAt,
      lastMessageAt: new Date(),
    },
  });

  const priorMessageCount = conversation.messages.length + 1;
  const ongoingConversation = conversation.messages.length > 0;
  const scored = scoreInboundMessage(params.inboundText, conversation.leadScore, {
    priorMessageCount,
    leadStatus: conversation.lead.status,
    doNotContact: conversation.lead.doNotContact,
  });

  const isOptOut = scored.intent === "rejection";
  const business = conversation.user.business;

  let aiContent = scored.content;
  if (conversation.status === "AI_ACTIVE" && !isOptOut) {
    const grounded = await groundedReply({
      inbound: params.inboundText,
      businessName: business?.businessName || "our business",
      industry: business?.industry || "services",
      services: business?.services,
      location: business?.location,
      brandTone: business?.brandTone,
      fallback: scored.content,
      ongoingConversation,
    });
    aiContent = grounded.content;

    const connection = await prisma.whatsAppConnection.findUnique({
      where: { userId: params.userId },
    });
    const gate = await eligibilityCheck({
      userId: params.userId,
      leadId: conversation.leadId,
      conversationId: conversation.id,
    });

    if (conversation.status === "AI_ACTIVE" && gate.ok) {
      // Window is open after inbound → free-form text, never template/hello.
      try {
        await persistOutboundMessage({
          conversationId: conversation.id,
          sender: "AI",
          content: aiContent,
          toPhone: conversation.lead.phone || params.senderPhone || "",
          useTemplate: false,
          phoneNumberId: connection?.phoneNumberId,
        });
      } catch (err) {
        const reason = err instanceof Error ? err.message : "send_failed";
        await prisma.whatsAppMessage.create({
          data: {
            conversationId: conversation.id,
            direction: "outbound",
            sender: "SYSTEM",
            content: `Held AI reply (${reason}): ${aiContent}`,
            deliveryStatus: "failed",
          },
        });
      }
    } else if (conversation.status === "AI_ACTIVE" && !gate.ok) {
      if (gate.reason === "template_not_configured") {
        await prisma.nurtureJob.create({
          data: {
            userId: params.userId,
            leadId: conversation.leadId,
            conversationId: conversation.id,
            eventKey: `nurture:${conversation.id}:template_required:${Date.now()}`,
            dueAt: new Date(),
            status: "held",
            holdReason: "template_not_configured",
            processedAt: new Date(),
          },
        }).catch(() => null);
      }
      await prisma.whatsAppMessage.create({
        data: {
          conversationId: conversation.id,
          direction: "outbound",
          sender: "SYSTEM",
          content: `Held AI reply (${gate.reason}): ${aiContent}`,
          deliveryStatus: "failed",
        },
      });
    }
  }

  const nextStatus = isOptOut
    ? "DO_NOT_CONTACT"
    : scored.suggestedStatus === "CONVERSION_READY"
      ? "CONVERSION_READY"
      : scored.suggestedStatus;

  await prisma.lead.update({
    where: { id: conversation.leadId },
    data: {
      score: scored.leadScore,
      status: nextStatus,
      engagementLevel:
        scored.leadScore >= 70 ? "high" : scored.leadScore >= 40 ? "medium" : "low",
      lastActivityAt: new Date(),
      category: scored.readyForConversion
        ? "hot"
        : isOptOut
          ? "cold"
          : conversation.lead.category,
      ...(isOptOut ? { doNotContact: true, optIn: false } : {}),
    },
  });

  const updated = await prisma.whatsAppConversation.update({
    where: { id: conversation.id },
    data: {
      leadScore: scored.leadScore,
      sentiment: scored.sentiment,
      intent: scored.intent,
      intentConfidence: scored.intentConfidence,
      scoringBreakdown: appendScoreHistory(conversation.scoringBreakdown, scored),
      readyForConversion: scored.readyForConversion && !isOptOut,
      escalateToOwner: scored.escalateToOwner,
      followUpDelayHours: scored.followUpDelayHours,
      lastMessageAt: new Date(),
      serviceWindowExpiresAt: windowExpiresAt,
      ...(isOptOut ? { status: "CLOSED", optOutAt: new Date() } : {}),
    },
    include: { lead: true, messages: { orderBy: { createdAt: "asc" } } },
  });

  if (isOptOut) {
    await cancelQueuedJobsForConversation(conversation.id, "opt_out");
    await prisma.notification.create({
      data: {
        userId: params.userId,
        type: "lead",
        title: "Lead opted out",
        message: `${conversation.lead.name} rejected follow-ups. Conversation closed.`,
        href: "/dashboard/leads",
      },
    });
  } else {
    const notified = await notifyReadyIfNeeded({
      userId: params.userId,
      leadId: conversation.leadId,
      leadName: conversation.lead.name,
      leadScore: scored.leadScore,
      intentLabel: scored.intentLabel,
      readyForConversion: scored.readyForConversion,
    });

    if (scored.readyForConversion || notified) {
      await cancelQueuedJobsForConversation(conversation.id, "conversion_ready");
    } else if (scored.followUpDelayHours > 0 && conversation.status === "AI_ACTIVE") {
      await enqueueNurtureJob({
        userId: params.userId,
        leadId: conversation.leadId,
        conversationId: conversation.id,
        delayHours: scored.followUpDelayHours,
      });
    }
  }

  return { conversation: updated, scored, deduped: false };
}

/** Alias kept for existing callers. */
export const handleInboundScored = processInboundForConversation;

/**
 * Nurture tick (EV-08): process due jobs with eligibility recheck.
 */
export async function runNurtureTick(userId: string) {
  const now = new Date();
  const due = await prisma.nurtureJob.findMany({
    where: {
      userId,
      status: "queued",
      dueAt: { lte: now },
    },
    include: {
      conversation: { include: { lead: true } },
      lead: true,
    },
    orderBy: { dueAt: "asc" },
    take: 50,
  });

  const results: Array<{ id: string; name: string; status: string; holdReason?: string | null }> =
    [];
  let processed = 0;

  for (const job of due) {
    const sentCount = await countSentNurtureAttempts(job.conversationId);
    if (sentCount >= MAX_NURTURE_ATTEMPTS) {
      await prisma.nurtureJob.update({
        where: { id: job.id },
        data: {
          status: "held",
          holdReason: "max_attempts_human_review",
          processedAt: new Date(),
        },
      });
      results.push({
        id: job.conversationId,
        name: job.lead.name,
        status: "held",
        holdReason: "max_attempts_human_review",
      });
      continue;
    }

    if (job.conversation.readyForConversion) {
      await prisma.nurtureJob.update({
        where: { id: job.id },
        data: {
          status: "canceled",
          holdReason: "conversion_ready",
          processedAt: new Date(),
        },
      });
      results.push({
        id: job.conversationId,
        name: job.lead.name,
        status: "canceled",
        holdReason: "conversion_ready",
      });
      continue;
    }

    const gate = await eligibilityCheck({
      userId,
      leadId: job.leadId,
      conversationId: job.conversationId,
    });

    if (!gate.ok) {
      await prisma.nurtureJob.update({
        where: { id: job.id },
        data: {
          status: gate.reason === "owner_takeover" ? "canceled" : "held",
          holdReason: gate.reason,
          processedAt: new Date(),
        },
      });
      results.push({
        id: job.conversationId,
        name: job.lead.name,
        status: gate.reason === "owner_takeover" ? "canceled" : "held",
        holdReason: gate.reason,
      });
      continue;
    }

    const connection = await prisma.whatsAppConnection.findUnique({ where: { userId } });
    const first = job.lead.name.split(" ")[0] || "there";
    // Open chats: no greeting spam. Outside window: approved template body only.
    const followUp = gate.windowOpen
      ? job.conversation.leadScore >= 60
        ? `Just checking in — still interested in booking? I can hold a spot for you.`
        : `Wanted to follow up on your enquiry. Happy to answer any questions.`
      : job.conversation.leadScore >= 60
        ? `Hi ${first}, just checking in — still interested in booking? I can hold a spot for you.`
        : `Hi ${first}, wanted to follow up on your enquiry. Happy to answer any questions.`;

    try {
      await persistOutboundMessage({
        conversationId: job.conversationId,
        sender: job.conversation.status === "MANUAL" ? "OWNER" : "AI",
        content: followUp,
        toPhone: job.lead.phone || "",
        useTemplate: gate.useTemplate,
        phoneNumberId: connection?.phoneNumberId,
      });

      await prisma.whatsAppConversation.update({
        where: { id: job.conversationId },
        data: {
          lastMessageAt: new Date(),
          followUpDelayHours: job.conversation.leadScore >= 60 ? 4 : 24,
          // Template sends do not open the customer-care window — only inbound does.
        },
      });

      await prisma.lead.update({
        where: { id: job.leadId },
        data: { lastActivityAt: new Date() },
      });

      await prisma.nurtureJob.update({
        where: { id: job.id },
        data: { status: "sent", processedAt: new Date(), holdReason: null },
      });

      processed += 1;
      results.push({ id: job.conversationId, name: job.lead.name, status: "sent" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "send_failed";
      const held = msg === "template_not_configured";
      await prisma.nurtureJob.update({
        where: { id: job.id },
        data: {
          status: held ? "held" : "failed",
          holdReason: held ? "template_not_configured" : null,
          lastError: msg,
          processedAt: new Date(),
        },
      });
      results.push({
        id: job.conversationId,
        name: job.lead.name,
        status: held ? "held" : "failed",
        holdReason: held ? "template_not_configured" : msg,
      });
    }
  }

  if (due.length === 0) {
    const legacy = await processLegacyFollowups(userId);
    processed += legacy.processed;
    results.push(...legacy.results);
  }

  await prisma.notification.create({
    data: {
      userId,
      type: "jobs",
      title: "Follow-up jobs ran",
      message: `Nurture tick processed ${processed} WhatsApp follow-up(s).`,
      href: "/dashboard/whatsapp",
    },
  });

  return { processed, results };
}

async function processLegacyFollowups(userId: string) {
  const conversations = await prisma.whatsAppConversation.findMany({
    where: {
      userId,
      status: { in: ["AI_ACTIVE"] },
      readyForConversion: false,
    },
    include: { lead: true },
  });

  const results: Array<{ id: string; name: string; status: string; holdReason?: string | null }> =
    [];
  let processed = 0;

  for (const conversation of conversations) {
    const sentCount = await countSentNurtureAttempts(conversation.id);
    if (sentCount >= MAX_NURTURE_ATTEMPTS) {
      results.push({
        id: conversation.id,
        name: conversation.lead.name,
        status: "held",
        holdReason: "max_attempts_human_review",
      });
      continue;
    }

    const gate = await eligibilityCheck({
      userId,
      leadId: conversation.leadId,
      conversationId: conversation.id,
    });
    if (!gate.ok) {
      results.push({
        id: conversation.id,
        name: conversation.lead.name,
        status: "held",
        holdReason: gate.reason,
      });
      continue;
    }

    const connection = await prisma.whatsAppConnection.findUnique({ where: { userId } });
    const first = conversation.lead.name.split(" ")[0] || "there";
    const followUp = gate.windowOpen
      ? conversation.leadScore >= 60
        ? `Just checking in — still interested in booking? I can hold a spot for you.`
        : `Wanted to follow up on your enquiry. Happy to answer any questions.`
      : conversation.leadScore >= 60
        ? `Hi ${first}, just checking in — still interested in booking? I can hold a spot for you.`
        : `Hi ${first}, wanted to follow up on your enquiry. Happy to answer any questions.`;

    try {
      await persistOutboundMessage({
        conversationId: conversation.id,
        sender: "AI",
        content: followUp,
        toPhone: conversation.lead.phone || "",
        useTemplate: gate.useTemplate,
        phoneNumberId: connection?.phoneNumberId,
      });

      await prisma.whatsAppConversation.update({
        where: { id: conversation.id },
        data: {
          lastMessageAt: new Date(),
          followUpDelayHours: conversation.leadScore >= 60 ? 4 : 24,
        },
      });
      await prisma.lead.update({
        where: { id: conversation.leadId },
        data: { lastActivityAt: new Date() },
      });

      processed += 1;
      results.push({ id: conversation.id, name: conversation.lead.name, status: "sent" });
    } catch (err) {
      results.push({
        id: conversation.id,
        name: conversation.lead.name,
        status: "failed",
        holdReason: err instanceof Error ? err.message : "send_failed",
      });
    }
  }

  return { processed, results };
}

export async function processScheduledFollowUps() {
  return {
    processed: 0,
    mock: true,
    note: "BullMQ/Redis follow-up jobs mocked — timing rules live in scoreInboundMessage.followUpDelayHours",
  };
}
