export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";
import {
  DEMO_INBOUND_SAMPLES,
  connectWhatsApp,
  disconnectWhatsApp,
  ensurePlatformWhatsAppInbox,
  getConnectionSnapshot,
  getConfiguredDisplayNumber,
  isEmbeddedSignupEnabled,
  isMockWhatsAppEnabled,
  handleInboundScored,
  processDueJobs,
  releaseToAi,
  sendOwnerMessage,
  startChatByPhone,
  takeoverConversation,
} from "@/lib/services/whatsapp";

export async function GET(req: Request) {
  try {
    const session = await requireSession();

    if (new URL(req.url).searchParams.get("refresh") === "1") {
      return jsonOk({ conversations: await listConversationsForUser(session.id) });
    }
    // Shared Cloud number: keep the platform inbox connected for inbound routing.
    await ensurePlatformWhatsAppInbox();
    // Mock/demo: keep auto-connect. Live Embedded Signup: each business connects itself.
    const existing = await getConnectionSnapshot(session.id);
    if (existing.status !== "CONNECTED" && isMockWhatsAppEnabled()) {
      await connectWhatsApp(session.id);
    }

    const [conversations, connection, heldJobs] = await Promise.all([
      listConversationsForUser(session.id),
      getConnectionSnapshot(session.id),
      prisma.nurtureJob.findMany({
        where: { userId: session.id, status: "held" },
        orderBy: { updatedAt: "desc" },
        take: 10,
      }),
    ]);
    return jsonOk({
      conversations,
      connection,
      heldJobs,
      platformNumber: connection.displayNumber || getConfiguredDisplayNumber(),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

const messageSchema = z.object({
  conversationId: z.string().optional(),
  messageId: z.string().optional(),
  action: z.enum([
    "connect",
    "disconnect",
    "simulate_reply",
    "simulate_inbound",
    "takeover",
    "release_to_ai",
    "send_owner",
    "run_followups",
    "start_chat",
    "delete_message",
    "clear_chat",
    "delete_conversation",
  ]),
  content: z.string().optional(),
  phone: z.string().optional(),
});

async function listConversationsForUser(userId: string) {
  return prisma.whatsAppConversation.findMany({
    where: { userId },
    include: {
      lead: true,
      messages: { orderBy: { createdAt: "asc" } },
      nurtureJobs: {
        where: { status: { in: ["queued", "held"] } },
        orderBy: { dueAt: "asc" },
        take: 5,
      },
    },
    orderBy: { lastMessageAt: "desc" },
  });
}

export async function POST(req: Request) {
  try {
    const session = await requireSession();
    const data = messageSchema.parse(await req.json());

    if (data.action === "connect") {
      if (isEmbeddedSignupEnabled() && !isMockWhatsAppEnabled()) {
        return jsonError("Use Login with Facebook to connect your WhatsApp Business account.", 400);
      }
      const { snapshot } = await connectWhatsApp(session.id);
      return jsonOk({ connection: snapshot, message: "WhatsApp connected." });
    }

    if (data.action === "disconnect") {
      const snapshot = await disconnectWhatsApp(session.id);
      return jsonOk({ connection: snapshot, message: "WhatsApp disconnected." });
    }

    if (data.action === "start_chat") {
      const phone = (data.phone || data.content || "").trim();
      if (!phone) return jsonError("Phone number required");
      try {
        const result = await startChatByPhone(session.id, phone);
        const conversations = await listConversationsForUser(session.id);
        return jsonOk({
          conversation: result.conversation,
          created: result.created,
          conversations,
          message: result.created
            ? `Started chat with ${result.conversation.lead.phone}`
            : `Opened existing chat with ${result.conversation.lead.phone}`,
        });
      } catch (err) {
        return jsonError(err instanceof Error ? err.message : "Could not start chat", 400);
      }
    }

    if (data.action === "run_followups") {
      const { processed, results } = await processDueJobs(session.id);
      const conversations = await listConversationsForUser(session.id);
      const connection = await getConnectionSnapshot(session.id);
      return jsonOk({
        processed,
        results,
        conversations,
        connection,
        message: `Ran follow-up jobs for ${processed} conversation(s).`,
      });
    }

    if (!data.conversationId) return jsonError("conversationId required");

    if (data.action === "takeover") {
      const updated = await takeoverConversation(session.id, data.conversationId);
      if (!updated) return jsonError("Conversation not found", 404);
      return jsonOk({ conversation: updated });
    }

    if (data.action === "release_to_ai") {
      const result = await releaseToAi(session.id, data.conversationId);
      if (!result) return jsonError("Conversation not found", 404);
      return jsonOk({
        conversation: result.conversation,
        eligibility: result.eligibility,
      });
    }

    if (data.action === "send_owner") {
      if (!data.content?.trim()) return jsonError("Message required");
      try {
        const updated = await sendOwnerMessage({
          userId: session.id,
          conversationId: data.conversationId,
          content: data.content.trim(),
        });
        if (!updated) return jsonError("Conversation not found", 404);
        return jsonOk({ conversation: updated });
      } catch (err) {
        return jsonError(err instanceof Error ? err.message : "Send failed", 400);
      }
    }

    if (data.action === "delete_message") {
      if (!data.messageId) return jsonError("messageId required");
      const owned = await prisma.whatsAppConversation.findFirst({
        where: { id: data.conversationId, userId: session.id },
        select: { id: true },
      });
      if (!owned) return jsonError("Conversation not found", 404);
      const deleted = await prisma.whatsAppMessage.deleteMany({
        where: { id: data.messageId, conversationId: data.conversationId },
      });
      if (deleted.count === 0) return jsonError("Message not found", 404);
      const conversations = await listConversationsForUser(session.id);
      const conversation = conversations.find((c) => c.id === data.conversationId) || null;
      return jsonOk({
        conversations,
        conversation,
        message: "Message deleted.",
      });
    }

    if (data.action === "clear_chat") {
      const owned = await prisma.whatsAppConversation.findFirst({
        where: { id: data.conversationId, userId: session.id },
        select: { id: true },
      });
      if (!owned) return jsonError("Conversation not found", 404);
      await prisma.whatsAppMessage.deleteMany({
        where: { conversationId: data.conversationId },
      });
      const conversations = await listConversationsForUser(session.id);
      const conversation = conversations.find((c) => c.id === data.conversationId) || null;
      return jsonOk({
        conversations,
        conversation,
        message: "Chat cleared.",
      });
    }

    if (data.action === "delete_conversation") {
      const owned = await prisma.whatsAppConversation.findFirst({
        where: { id: data.conversationId, userId: session.id },
        select: { id: true },
      });
      if (!owned) return jsonError("Conversation not found", 404);
      await prisma.whatsAppConversation.delete({
        where: { id: data.conversationId },
      });
      const conversations = await listConversationsForUser(session.id);
      return jsonOk({
        conversations,
        conversation: null,
        message: "Chat deleted.",
      });
    }

    // simulate_reply / simulate_inbound — demo inbound + score + AI
    if (!(await getConnectionSnapshot(session.id)).mockMode) {
      return jsonError("Use your phone to send a message to the live inbox.", 400);
    }
    const inbound = data.content?.trim() || pick(DEMO_INBOUND_SAMPLES);
    const result = await handleInboundScored({
      userId: session.id,
      conversationId: data.conversationId!,
      inboundText: inbound,
    });

    const conversations = await listConversationsForUser(session.id);
    return jsonOk({
      conversations,
      conversation: result.conversation,
      scored: result.scored,
      deduped: result.deduped,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

function pick<T>(arr: T[]) {
  return arr[Math.floor(Math.random() * arr.length)];
}
