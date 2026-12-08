/**
 * WhatsApp Cloud product path — Module M06.
 * Connection, eligibility, nurture jobs, ready notify, grounded AI reply, webhooks.
 */

import { prisma } from "@/lib/db";
import { isLiveOnboardingAiConfigured } from "@/lib/services/ai";
import { GoogleGenerativeAI } from "@google/generative-ai";
import Groq from "groq-sdk";
import {
  DEMO_INBOUND_SAMPLES,
  initialOutreach,
  scoreInboundMessage,
  type IntentScoreResult,
} from "./scoring";
import {
  fetchPhoneNumberProfile,
  getConfiguredDisplayNumber,
  getConfiguredPhoneNumberId,
  getConfiguredWabaId,
  getFollowupTemplateLanguage,
  getFollowupTemplateName,
  hasLiveWhatsAppCredentials,
  isMockWhatsAppEnabled,
  listMessageTemplates,
  normalizePhone,
  parseWebhookPayload,
  phonesMatch,
  sendCloudTemplate,
  sendCloudText,
  isLiveWhatsAppCloudEnabled,
  hasWhatsAppAppSecret,
  verifyWebhookSignature,
  type ParsedInboundMessage,
} from "./cloud";

export * from "./scoring";
export * from "./cloud";

export type WhatsAppConnectionSnapshot = {
  connected: boolean;
  status: "CONNECTED" | "DISCONNECTED" | "INVALID";
  phoneNumberId: string | null;
  displayNumber: string | null;
  wabaId: string | null;
  tokenPreview: string | null;
  templatesReady: boolean;
  followupTemplate: string | null;
  webhookSecretConfigured: boolean;
  mockMode: boolean;
  liveCloud: boolean;
};

export type EligibilityResult = {
  ok: boolean;
  reason?: string;
  useTemplate: boolean;
  windowOpen: boolean;
};

const SERVICE_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Account that owns the shared Cloud number inbox (inbound from anyone). */
export function getWhatsAppInboxUserEmail() {
  return (process.env.WHATSAPP_INBOX_USER_EMAIL || "owner@fitstudio.demo").trim().toLowerCase();
}

export async function resolvePlatformInboxUserId(): Promise<string | null> {
  const email = getWhatsAppInboxUserEmail();
  const byEmail = await prisma.user.findUnique({ where: { email } });
  if (byEmail) return byEmail.id;

  const owner = await prisma.user.findFirst({
    where: { role: "OWNER" },
    orderBy: { createdAt: "asc" },
  });
  return owner?.id ?? null;
}

/**
 * Ensure the platform WhatsApp number is connected to the inbox account
 * so anyone messaging +display number is accepted and routed.
 */
export async function ensurePlatformWhatsAppInbox() {
  const userId = await resolvePlatformInboxUserId();
  if (!userId) {
    return { ok: false as const, error: "inbox_user_missing" };
  }
  if (!isLiveWhatsAppCloudEnabled() && isMockWhatsAppEnabled()) {
    // Demo/mock: still attach mock connection so product path works
    const { snapshot } = await connectWhatsApp(userId);
    return { ok: true as const, userId, snapshot };
  }
  if (!hasLiveWhatsAppCredentials() && !isMockWhatsAppEnabled()) {
    return { ok: false as const, error: "credentials_missing" };
  }
  const { snapshot } = await connectWhatsApp(userId);
  return { ok: true as const, userId, snapshot };
}

export async function getConnectionSnapshot(userId: string): Promise<WhatsAppConnectionSnapshot> {
  const row = await prisma.whatsAppConnection.findUnique({ where: { userId } });
  const status = (row?.status as WhatsAppConnectionSnapshot["status"]) || "DISCONNECTED";
  const followupTemplate = getFollowupTemplateName() || null;
  return {
    connected: status === "CONNECTED",
    status,
    phoneNumberId: row?.phoneNumberId ?? null,
    displayNumber: row?.displayNumber ?? null,
    wabaId: row?.wabaId ?? null,
    tokenPreview: row?.tokenPreview ?? null,
    templatesReady: row?.templatesReady ?? false,
    followupTemplate,
    webhookSecretConfigured: hasWhatsAppAppSecret(),
    mockMode: isMockWhatsAppEnabled(),
    liveCloud: isLiveWhatsAppCloudEnabled(),
  };
}

export async function connectWhatsApp(userId: string) {
  const phoneNumberId = getConfiguredPhoneNumberId();
  let displayNumber = getConfiguredDisplayNumber();
  const wabaId = getConfiguredWabaId() || null;
  const tokenPreview = isLiveWhatsAppCloudEnabled()
    ? `${(process.env.WHATSAPP_TOKEN || "").slice(0, 8)}…`
    : "EAAG...mock_wa_token";

  let templatesReady = Boolean(getFollowupTemplateName()) || !isLiveWhatsAppCloudEnabled();
  let status: "CONNECTED" | "INVALID" = "CONNECTED";

  if (isLiveWhatsAppCloudEnabled()) {
    const profile = await fetchPhoneNumberProfile(phoneNumberId);
    if (!profile) {
      status = "INVALID";
    } else {
      displayNumber = profile.displayPhoneNumber || displayNumber;
    }
    if (wabaId) {
      const templates = await listMessageTemplates(wabaId);
      const followup = getFollowupTemplateName();
      templatesReady = followup
        ? templates.some((t) => t.name === followup && t.status === "APPROVED")
        : templates.some((t) => t.status === "APPROVED");
    } else {
      templatesReady = Boolean(getFollowupTemplateName());
    }
  }

  const connection = await prisma.whatsAppConnection.upsert({
    where: { userId },
    create: {
      userId,
      status,
      phoneNumberId,
      displayNumber,
      wabaId,
      tokenPreview,
      templatesReady,
      connectedAt: status === "CONNECTED" ? new Date() : null,
      disconnectedAt: null,
    },
    update: {
      status,
      phoneNumberId,
      displayNumber,
      wabaId,
      tokenPreview,
      templatesReady,
      connectedAt: status === "CONNECTED" ? new Date() : null,
      disconnectedAt: null,
    },
  });

  return getConnectionSnapshot(userId).then((snap) => ({ connection, snapshot: snap }));
}

export async function disconnectWhatsApp(userId: string) {
  await prisma.whatsAppConnection.upsert({
    where: { userId },
    create: {
      userId,
      status: "DISCONNECTED",
      templatesReady: false,
      disconnectedAt: new Date(),
    },
    update: {
      status: "DISCONNECTED",
      templatesReady: false,
      disconnectedAt: new Date(),
    },
  });

  await prisma.nurtureJob.updateMany({
    where: { userId, status: "queued" },
    data: { status: "held", holdReason: "whatsapp_disconnected", processedAt: new Date() },
  });

  return getConnectionSnapshot(userId);
}

/** FR-044 / FR-047 gates before outbound send. */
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

  if (!connection || connection.status !== "CONNECTED") {
    return { ok: false, reason: "whatsapp_not_connected", useTemplate: false, windowOpen: false };
  }

  const subStatus = subscription?.status || "TRIALING";
  if (subStatus === "PAST_DUE" || subStatus === "CANCELED") {
    return { ok: false, reason: "entitlement_blocked", useTemplate: false, windowOpen: false };
  }

  if (lead.doNotContact || lead.status === "DO_NOT_CONTACT") {
    return { ok: false, reason: "do_not_contact", useTemplate: false, windowOpen: false };
  }

  if (!lead.optIn || conversation.optOutAt) {
    return { ok: false, reason: "opt_out", useTemplate: false, windowOpen: false };
  }

  if (conversation.status === "MANUAL") {
    return { ok: false, reason: "owner_takeover", useTemplate: false, windowOpen: false };
  }

  if (conversation.status === "CLOSED") {
    return { ok: false, reason: "conversation_closed", useTemplate: false, windowOpen: false };
  }

  const windowOpen =
    !!conversation.serviceWindowExpiresAt &&
    conversation.serviceWindowExpiresAt.getTime() > Date.now();

  const useTemplate = !windowOpen;
  if (useTemplate && isLiveWhatsAppCloudEnabled() && !getFollowupTemplateName()) {
    return {
      ok: false,
      reason: "template_not_configured",
      useTemplate: true,
      windowOpen: false,
    };
  }

  return {
    ok: true,
    useTemplate,
    windowOpen,
  };
}

export async function groundedReply(params: {
  inbound: string;
  businessName: string;
  industry: string;
  services?: string | null;
  location?: string | null;
  brandTone?: string | null;
  fallback: string;
}): Promise<{ content: string; source: "gemini" | "groq" | "mock" }> {
  if (!isLiveOnboardingAiConfigured()) {
    return { content: params.fallback, source: "mock" };
  }

  const system = `You are a WhatsApp assistant for ${params.businessName} (${params.industry}).
Only answer using the business facts below. If unknown, say you will have the team follow up.
Keep replies under 60 words, conversational, WhatsApp-friendly.
Facts:
- Services: ${params.services || "general offerings"}
- Location: ${params.location || "local"}
- Tone: ${params.brandTone || "friendly professional"}`;

  const geminiKey = (process.env.GEMINI_API_KEY || "").trim();
  const groqKey = (process.env.GROQ_API_KEY || "").trim();

  if (geminiKey) {
    try {
      const genAI = new GoogleGenerativeAI(geminiKey);
      const model = genAI.getGenerativeModel({
        model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
      });
      const result = await model.generateContent(`${system}\n\nLead message: ${params.inbound}`);
      const text = result.response.text()?.trim();
      if (text) return { content: text, source: "gemini" };
    } catch {
      /* fall through */
    }
  }

  if (groqKey) {
    try {
      const groq = new Groq({ apiKey: groqKey });
      const completion = await groq.chat.completions.create({
        model: process.env.GROQ_MODEL || "openai/gpt-oss-20b",
        messages: [
          { role: "system", content: system },
          { role: "user", content: params.inbound },
        ],
        temperature: 0.4,
        max_tokens: 180,
      });
      const text = completion.choices[0]?.message?.content?.trim();
      if (text) return { content: text, source: "groq" };
    } catch {
      /* fall through */
    }
  }

  return { content: params.fallback, source: "mock" };
}

export async function enqueueNurtureJob(params: {
  userId: string;
  leadId: string;
  conversationId: string;
  delayHours: number;
  eventSuffix?: string;
}) {
  if (params.delayHours <= 0) return null;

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

export async function cancelQueuedJobsForConversation(conversationId: string, reason: string) {
  return prisma.nurtureJob.updateMany({
    where: { conversationId, status: "queued" },
    data: { status: "canceled", holdReason: reason, processedAt: new Date() },
  });
}

async function persistOutboundMessage(params: {
  conversationId: string;
  sender: "AI" | "OWNER" | "SYSTEM";
  content: string;
  toPhone: string;
  useTemplate: boolean;
  phoneNumberId?: string | null;
}) {
  const templateName = getFollowupTemplateName();
  let send;
  if (params.useTemplate) {
    if (!templateName && isLiveWhatsAppCloudEnabled()) {
      throw new Error("template_not_configured");
    }
    const name = templateName || "hello_world";
    send = await sendCloudTemplate({
      toPhone: params.toPhone,
      templateName: name,
      languageCode: getFollowupTemplateLanguage(),
      // hello_world has no body vars; custom templates may pass one short param
      bodyParams: name === "hello_world" ? undefined : [params.content.slice(0, 120)],
      phoneNumberId: params.phoneNumberId || undefined,
    });
  } else {
    send = await sendCloudText({
      toPhone: params.toPhone,
      body: params.content,
      phoneNumberId: params.phoneNumberId || undefined,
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
      content: params.useTemplate && templateName ? `[template:${templateName}] ${params.content}` : params.content,
      providerMessageId: send.providerMessageId,
      deliveryStatus: send.deliveryStatus,
    },
  });
}

export async function processDueJobs(userId: string) {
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
    const followUp =
      job.conversation.leadScore >= 60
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
          ...(gate.windowOpen
            ? {}
            : { serviceWindowExpiresAt: new Date(Date.now() + SERVICE_WINDOW_MS) }),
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
      await prisma.nurtureJob.update({
        where: { id: job.id },
        data: {
          status: "failed",
          lastError: err instanceof Error ? err.message : "send_failed",
          processedAt: new Date(),
        },
      });
      results.push({ id: job.conversationId, name: job.lead.name, status: "failed" });
    }
  }

  // Demo fallback: if no NurtureJob rows yet, tick legacy delay-based conversations once.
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
    const followUp =
      conversation.leadScore >= 60
        ? `Hi ${first}, just checking in — still interested in booking? I can hold a spot for you.`
        : `Hi ${first}, wanted to follow up on your enquiry. Happy to answer any questions.`;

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
  }

  return { processed, results };
}

/** Idempotent Ready notify (FR-085 / FR-050): one dashboard + mock email log per lead. */
export async function notifyReadyIfNeeded(params: {
  userId: string;
  leadId: string;
  leadName: string;
  leadScore: number;
  intentLabel: string;
  readyForConversion: boolean;
}) {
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
    },
  });

  console.info(
    `[mock-email] Ready alert → owner for lead ${params.leadName} (score ${params.leadScore})`
  );

  return true;
}

export async function handleInboundScored(params: {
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
      return { conversation: refreshed!, scored: null as IntentScoreResult | null, deduped: true };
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

  const scored = scoreInboundMessage(params.inboundText, conversation.leadScore, {
    priorMessageCount: conversation.messages.length + 1,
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

    if (gate.ok || gate.reason === "owner_takeover") {
      // AI replies only when AI_ACTIVE; eligibility already checked above for ok path
    }
    if (conversation.status === "AI_ACTIVE" && gate.ok) {
      await persistOutboundMessage({
        conversationId: conversation.id,
        sender: "AI",
        content: aiContent,
        toPhone: conversation.lead.phone || params.senderPhone || "",
        useTemplate: false,
        phoneNumberId: connection?.phoneNumberId,
      });
    } else if (conversation.status === "AI_ACTIVE" && !gate.ok) {
      // Still store a local AI draft as system note when blocked? Prefer skip send.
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
      scoringBreakdown: JSON.stringify({
        intentLabel: scored.intentLabel,
        sentimentScore: scored.sentimentScore,
        behavioralSignals: scored.behavioralSignals,
        scoringBreakdown: scored.scoringBreakdown,
        leadScoreDelta: scored.leadScoreDelta,
        followUpDelayHours: scored.followUpDelayHours,
        escalateToOwner: scored.escalateToOwner,
      }),
      readyForConversion: scored.readyForConversion && !isOptOut,
      escalateToOwner: scored.escalateToOwner,
      followUpDelayHours: scored.followUpDelayHours,
      lastMessageAt: new Date(),
      serviceWindowExpiresAt: new Date(Date.now() + SERVICE_WINDOW_MS),
      ...(isOptOut
        ? { status: "CLOSED", optOutAt: new Date() }
        : {}),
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
      },
    });
  } else {
    await notifyReadyIfNeeded({
      userId: params.userId,
      leadId: conversation.leadId,
      leadName: conversation.lead.name,
      leadScore: scored.leadScore,
      intentLabel: scored.intentLabel,
      readyForConversion: scored.readyForConversion,
    });

    if (scored.followUpDelayHours > 0 && conversation.status === "AI_ACTIVE") {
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

export async function findUserIdByPhoneNumberId(phoneNumberId: string) {
  const configured = getConfiguredPhoneNumberId();
  // Prefer the designated platform inbox when this is our shared Cloud number
  if (phoneNumberId === configured || !phoneNumberId) {
    const ensured = await ensurePlatformWhatsAppInbox();
    if (ensured.ok) return ensured.userId;
  }

  const inboxId = await resolvePlatformInboxUserId();
  if (inboxId) {
    const inboxConn = await prisma.whatsAppConnection.findFirst({
      where: { userId: inboxId, phoneNumberId, status: "CONNECTED" },
    });
    if (inboxConn) return inboxId;
  }

  const row = await prisma.whatsAppConnection.findFirst({
    where: { phoneNumberId, status: "CONNECTED" },
    orderBy: { connectedAt: "asc" },
  });
  return row?.userId ?? null;
}

export async function findConversationByInboundPhone(userId: string, fromPhone: string) {
  const leads = await prisma.lead.findMany({
    where: { userId, phone: { not: null } },
    include: { conversation: true },
  });
  const match = leads.find((l) => phonesMatch(l.phone, fromPhone));
  return match?.conversation ?? null;
}

/** Match an existing thread for this WhatsApp sender across the platform inbox. */
export async function findConversationByInboundPhoneGlobal(fromPhone: string) {
  const leads = await prisma.lead.findMany({
    where: { phone: { not: null }, conversation: { isNot: null } },
    include: { conversation: true },
    take: 500,
  });
  const match = leads.find((l) => phonesMatch(l.phone, fromPhone) && l.conversation);
  return match?.conversation ?? null;
}

export async function applyDeliveryStatus(params: {
  userId: string;
  providerMessageId: string;
  status: string;
}) {
  const msg = await prisma.whatsAppMessage.findFirst({
    where: {
      providerMessageId: params.providerMessageId,
      conversation: { userId: params.userId },
    },
  });
  if (!msg) return null;
  return prisma.whatsAppMessage.update({
    where: { id: msg.id },
    data: { deliveryStatus: params.status },
  });
}

export async function processWebhookInbound(rawBody: string, signature: string | null) {
  if (!verifyWebhookSignature(rawBody, signature)) {
    return { ok: false as const, error: "invalid_signature", status: 401 };
  }

  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return { ok: false as const, error: "invalid_json", status: 400 };
  }

  const { messages, statuses } = parseWebhookPayload(body);
  const handled: Array<{ providerMessageId: string; result: string }> = [];

  for (const st of statuses) {
    const userId =
      (st.phoneNumberId && (await findUserIdByPhoneNumberId(st.phoneNumberId))) ||
      (await findUserIdByAnyProviderMessage(st.providerMessageId));
    if (!userId) {
      handled.push({ providerMessageId: st.providerMessageId, result: "status_user_not_found" });
      continue;
    }
    await applyDeliveryStatus({
      userId,
      providerMessageId: st.providerMessageId,
      status: st.status,
    });
    handled.push({ providerMessageId: st.providerMessageId, result: "status_updated" });
  }

  for (const msg of messages) {
    await handleWebhookMessage(msg, handled);
  }

  return { ok: true as const, handled };
}

async function findUserIdByAnyProviderMessage(providerMessageId: string) {
  const msg = await prisma.whatsAppMessage.findFirst({
    where: { providerMessageId },
    include: { conversation: true },
  });
  return msg?.conversation.userId ?? null;
}

async function handleWebhookMessage(
  msg: ParsedInboundMessage,
  handled: Array<{ providerMessageId: string; result: string }>
) {
  // Shared Cloud number: always ensure platform inbox is connected, then route by lead phone.
  const existingGlobal = await findConversationByInboundPhoneGlobal(msg.from);
  let userId =
    existingGlobal?.userId ||
    (msg.phoneNumberId ? await findUserIdByPhoneNumberId(msg.phoneNumberId) : null);

  if (!userId) {
    const ensured = await ensurePlatformWhatsAppInbox();
    userId = ensured.ok ? ensured.userId : null;
  }

  if (!userId) {
    handled.push({ providerMessageId: msg.providerMessageId, result: "user_not_found" });
    return;
  }

  const existing = await prisma.whatsAppMessage.findFirst({
    where: {
      providerMessageId: msg.providerMessageId,
      conversation: { userId },
    },
  });
  if (existing) {
    handled.push({ providerMessageId: msg.providerMessageId, result: "deduped" });
    return;
  }

  let conversation =
    existingGlobal || (await findConversationByInboundPhone(userId, msg.from));
  if (!conversation) {
    const lead = await prisma.lead.create({
      data: {
        userId,
        name: `WhatsApp ${normalizePhone(msg.from) || msg.from}`,
        phone: normalizePhone(msg.from) || msg.from,
        status: "NEW",
        source: "whatsapp_inbound",
        optIn: true,
      },
    });
    conversation = await prisma.whatsAppConversation.create({
      data: {
        userId,
        leadId: lead.id,
        status: "AI_ACTIVE",
        serviceWindowExpiresAt: new Date(Date.now() + SERVICE_WINDOW_MS),
      },
    });
  }

  const result = await handleInboundScored({
    userId: conversation.userId,
    conversationId: conversation.id,
    inboundText: msg.text,
    providerMessageId: msg.providerMessageId,
    senderPhone: msg.from,
  });

  handled.push({
    providerMessageId: msg.providerMessageId,
    result: result.deduped ? "deduped" : "processed",
  });
}

export async function takeoverConversation(userId: string, conversationId: string) {
  const conversation = await prisma.whatsAppConversation.findFirst({
    where: { id: conversationId, userId },
  });
  if (!conversation) return null;

  await cancelQueuedJobsForConversation(conversationId, "owner_takeover");

  return prisma.whatsAppConversation.update({
    where: { id: conversationId },
    data: { status: "MANUAL" },
    include: { lead: true, messages: { orderBy: { createdAt: "asc" } } },
  });
}

export async function releaseToAi(userId: string, conversationId: string) {
  const conversation = await prisma.whatsAppConversation.findFirst({
    where: { id: conversationId, userId },
    include: { lead: true },
  });
  if (!conversation) return null;

  const updated = await prisma.whatsAppConversation.update({
    where: { id: conversationId },
    data: { status: "AI_ACTIVE" },
    include: { lead: true, messages: { orderBy: { createdAt: "asc" } } },
  });

  // FR-052: resume rechecks gates after leaving takeover
  const recheck = await eligibilityCheck({
    userId,
    leadId: conversation.leadId,
    conversationId,
  });

  if (recheck.ok && conversation.followUpDelayHours > 0) {
    await enqueueNurtureJob({
      userId,
      leadId: conversation.leadId,
      conversationId,
      delayHours: conversation.followUpDelayHours,
      eventSuffix: "resume",
    });
  }

  return { conversation: updated, eligibility: recheck };
}

export async function sendOwnerMessage(params: {
  userId: string;
  conversationId: string;
  content: string;
}) {
  const conversation = await prisma.whatsAppConversation.findFirst({
    where: { id: params.conversationId, userId: params.userId },
    include: { lead: true },
  });
  if (!conversation) return null;

  const connection = await prisma.whatsAppConnection.findUnique({
    where: { userId: params.userId },
  });
  if (!connection || connection.status !== "CONNECTED") {
    throw new Error("WhatsApp not connected");
  }

  const windowOpen =
    !!conversation.serviceWindowExpiresAt &&
    conversation.serviceWindowExpiresAt.getTime() > Date.now();

  await persistOutboundMessage({
    conversationId: conversation.id,
    sender: "OWNER",
    content: params.content,
    toPhone: conversation.lead.phone || "",
    useTemplate: !windowOpen,
    phoneNumberId: connection.phoneNumberId,
  });

  return prisma.whatsAppConversation.update({
    where: { id: conversation.id },
    data: {
      lastMessageAt: new Date(),
      status: "MANUAL",
      serviceWindowExpiresAt: new Date(Date.now() + SERVICE_WINDOW_MS),
    },
    include: { lead: true, messages: { orderBy: { createdAt: "asc" } } },
  });
}

export { DEMO_INBOUND_SAMPLES, initialOutreach, scoreInboundMessage };
