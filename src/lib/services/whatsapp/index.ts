/**
 * WhatsApp Cloud product path — Module M06.
 * Connection, webhooks, takeover, and thin wrappers over the nurturing ENGINE.
 */

import { prisma } from "@/lib/db";
import {
  fetchPhoneNumberProfile,
  getConfiguredDisplayNumber,
  getConfiguredPhoneNumberId,
  getConfiguredWabaId,
  getFacebookAppId,
  getFollowupTemplateName,
  getWhatsAppEmbeddedConfigId,
  getWhatsAppGraphVersion,
  hasLiveWhatsAppCredentials,
  isMockWhatsAppEnabled,
  listMessageTemplates,
  normalizePhone,
  parseWebhookPayload,
  phonesMatch,
  isLiveWhatsAppCloudEnabled,
  hasWhatsAppAppSecret,
  envWhatsAppToken,
  verifyWebhookSignature,
  type ParsedInboundMessage,
} from "./cloud";
import { resolveWhatsAppCredentials } from "./credentials";
import { isEmbeddedSignupEnabled } from "./embedded-signup";
import { encryptWhatsAppToken, tokenPreview } from "./token-crypto";
import {
  SERVICE_WINDOW_MS,
  cancelQueuedJobsForConversation,
  eligibilityCheck,
  enqueueNurtureJob,
  persistOutboundMessage,
  processInboundForConversation,
  runNurtureTick,
} from "./engine";

export * from "./scoring";
export * from "./cloud";
export * from "./engine";
export * from "./credentials";
export * from "./embedded-signup";
export * from "./token-crypto";

export type WhatsAppConnectionSnapshot = {
  connected: boolean;
  status: "CONNECTED" | "DISCONNECTED" | "INVALID";
  phoneNumberId: string | null;
  displayNumber: string | null;
  wabaId: string | null;
  tokenPreview: string | null;
  connectedVia: string | null;
  templatesReady: boolean;
  followupTemplate: string | null;
  webhookSecretConfigured: boolean;
  mockMode: boolean;
  liveCloud: boolean;
  embeddedSignup: {
    enabled: boolean;
    appId: string | null;
    configId: string | null;
    graphVersion: string;
  };
};

/** Account that owns the shared Cloud number inbox (inbound from anyone). */
export function getWhatsAppInboxUserEmail() {
  return (process.env.WHATSAPP_INBOX_USER_EMAIL || "owner@fitstudio.demo").trim().toLowerCase();
}

export async function resolvePlatformInboxUserId(): Promise<string | null> {
  const viva = await prisma.user.findUnique({
    where: { id: "campaignly-viva-owner-v1" },
    select: { id: true },
  });
  if (viva) return viva.id;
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
  const existing = await prisma.whatsAppConnection.findUnique({ where: { userId } });
  if (existing?.status === "DISCONNECTED") {
    return { ok: true as const, userId, snapshot: await getConnectionSnapshot(userId) };
  }
  if (existing?.status === "CONNECTED" && existing.connectedVia === "embedded_signup") {
    return { ok: true as const, userId, snapshot: await getConnectionSnapshot(userId) };
  }
  if (!isLiveWhatsAppCloudEnabled() && isMockWhatsAppEnabled()) {
    const { snapshot } = await connectWhatsApp(userId);
    return { ok: true as const, userId, snapshot };
  }
  if (!hasLiveWhatsAppCredentials()) {
    // Per-business Embedded Signup does not require the shared env token.
    return { ok: true as const, userId, snapshot: await getConnectionSnapshot(userId) };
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
    connectedVia: row?.connectedVia ?? null,
    templatesReady: row?.templatesReady ?? false,
    followupTemplate,
    webhookSecretConfigured: hasWhatsAppAppSecret(),
    mockMode: isMockWhatsAppEnabled(),
    liveCloud: isLiveWhatsAppCloudEnabled(),
    embeddedSignup: {
      enabled: isEmbeddedSignupEnabled(),
      appId: getFacebookAppId() || null,
      configId: getWhatsAppEmbeddedConfigId() || null,
      graphVersion: getWhatsAppGraphVersion(),
    },
  };
}

export async function connectWhatsApp(userId: string) {
  const phoneNumberId = getConfiguredPhoneNumberId();
  let displayNumber = getConfiguredDisplayNumber();
  const wabaId = getConfiguredWabaId() || null;
  const envToken = envWhatsAppToken();
  const preview = isLiveWhatsAppCloudEnabled()
    ? tokenPreview(envToken)
    : "EAAG...mock_wa_token";
  const accessTokenEnc =
    isLiveWhatsAppCloudEnabled() && envToken ? encryptWhatsAppToken(envToken) : null;

  let templatesReady = Boolean(getFollowupTemplateName()) || !isLiveWhatsAppCloudEnabled();
  let status: "CONNECTED" | "INVALID" = "CONNECTED";

  if (isLiveWhatsAppCloudEnabled() && envToken && phoneNumberId) {
    const profile = await fetchPhoneNumberProfile(phoneNumberId, envToken);
    if (!profile) {
      status = "INVALID";
    } else {
      displayNumber = profile.displayPhoneNumber || displayNumber;
    }
    if (wabaId) {
      const templates = await listMessageTemplates(wabaId, envToken);
      const followup = getFollowupTemplateName();
      templatesReady = followup
        ? templates.some((t) => t.name === followup && t.status === "APPROVED")
        : templates.some((t) => t.status === "APPROVED");
    } else {
      templatesReady = Boolean(getFollowupTemplateName());
    }
  } else if (isLiveWhatsAppCloudEnabled() && !envToken) {
    status = "INVALID";
  }

  const connection = await prisma.whatsAppConnection.upsert({
    where: { userId },
    create: {
      userId,
      status,
      phoneNumberId,
      displayNumber,
      wabaId,
      tokenPreview: preview,
      accessTokenEnc,
      connectedVia: "platform_env",
      templatesReady,
      connectedAt: status === "CONNECTED" ? new Date() : null,
      disconnectedAt: null,
    },
    update: {
      status,
      phoneNumberId,
      displayNumber,
      wabaId,
      tokenPreview: preview,
      accessTokenEnc,
      connectedVia: "platform_env",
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
      accessTokenEnc: null,
      tokenPreview: null,
      tokenExpiresAt: null,
      connectedVia: null,
      disconnectedAt: new Date(),
    },
  });

  await prisma.nurtureJob.updateMany({
    where: { userId, status: "queued" },
    data: { status: "held", holdReason: "whatsapp_disconnected", processedAt: new Date() },
  });

  return getConnectionSnapshot(userId);
}

/** @deprecated Prefer runNurtureTick — kept for API route compatibility. */
export async function processDueJobs(userId: string) {
  return runNurtureTick(userId);
}

export async function findUserIdByPhoneNumberId(phoneNumberId: string) {
  if (phoneNumberId) {
    const row = await prisma.whatsAppConnection.findFirst({
      where: { phoneNumberId, status: "CONNECTED" },
      orderBy: { connectedAt: "asc" },
    });
    if (row) return row.userId;
  }

  const configured = getConfiguredPhoneNumberId();
  if (!phoneNumberId || phoneNumberId === configured) {
    const ensured = await ensurePlatformWhatsAppInbox();
    if (ensured.ok) return ensured.userId;
  }

  return null;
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
  let userId = msg.phoneNumberId
    ? await findUserIdByPhoneNumberId(msg.phoneNumberId)
    : null;

  if (!userId) {
    const configured = getConfiguredPhoneNumberId();
    if (!msg.phoneNumberId || msg.phoneNumberId === configured) {
      const ensured = await ensurePlatformWhatsAppInbox();
      userId = ensured.ok ? ensured.userId : null;
    }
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

  let conversation = await findConversationByInboundPhone(userId, msg.from);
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

  const result = await processInboundForConversation({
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

/**
 * Start or open a chat by phone number (owner-initiated).
 * Finds an existing lead/conversation or creates one.
 */
export async function startChatByPhone(userId: string, rawPhone: string) {
  const phone = normalizePhone(rawPhone);
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 15) {
    throw new Error("Enter a valid phone number with country code (8–15 digits).");
  }

  const existing = await findConversationByInboundPhone(userId, phone);
  if (existing) {
    const conversation = await prisma.whatsAppConversation.findFirst({
      where: { id: existing.id, userId },
      include: { lead: true, messages: { orderBy: { createdAt: "asc" } } },
    });
    return { conversation: conversation!, created: false };
  }

  const leads = await prisma.lead.findMany({
    where: { userId, phone: { not: null } },
    include: { conversation: true },
  });
  const leadMatch = leads.find((l) => phonesMatch(l.phone, phone));

  let lead = leadMatch;
  if (!lead) {
    lead = await prisma.lead.create({
      data: {
        userId,
        name: `WhatsApp ${phone}`,
        phone,
        status: "NEW",
        source: "whatsapp_outbound_start",
        optIn: false,
      },
      include: { conversation: true },
    });
  }

  if (lead.conversation) {
    const conversation = await prisma.whatsAppConversation.findFirst({
      where: { id: lead.conversation.id, userId },
      include: { lead: true, messages: { orderBy: { createdAt: "asc" } } },
    });
    return { conversation: conversation!, created: false };
  }

  const conversation = await prisma.whatsAppConversation.create({
    data: {
      userId,
      leadId: lead.id,
      status: "MANUAL",
      serviceWindowExpiresAt: null,
    },
    include: { lead: true, messages: { orderBy: { createdAt: "asc" } } },
  });

  return { conversation, created: true };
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

  const recheck = await eligibilityCheck({
    userId,
    leadId: conversation.leadId,
    conversationId,
  });

  if (recheck.ok && conversation.followUpDelayHours > 0 && !conversation.readyForConversion) {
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

  const creds = await resolveWhatsAppCredentials(params.userId);
  await persistOutboundMessage({
    conversationId: conversation.id,
    sender: "OWNER",
    content: params.content,
    toPhone: conversation.lead.phone || "",
    useTemplate: !windowOpen,
    phoneNumberId: creds.phoneNumberId || connection.phoneNumberId,
    accessToken: creds.accessToken,
  });

  await cancelQueuedJobsForConversation(conversation.id, "owner_takeover");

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

