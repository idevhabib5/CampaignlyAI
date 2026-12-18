/**
 * Resolve the Cloud API token for a workspace.
 * Prefers the encrypted per-user business token from Embedded Signup.
 * Falls back to platform env credentials for the shared viva inbox.
 */

import { prisma } from "@/lib/db";
import {
  envWhatsAppToken,
  getConfiguredPhoneNumberId,
  getConfiguredWabaId,
  isLiveWhatsAppCloudEnabled,
} from "./cloud";
import { decryptWhatsAppToken } from "./token-crypto";

export type WhatsAppSendCredentials = {
  accessToken: string | null;
  phoneNumberId: string | null;
  wabaId: string | null;
  source: "embedded_signup" | "platform_env" | "mock";
};

export async function resolveWhatsAppCredentials(
  userId: string
): Promise<WhatsAppSendCredentials> {
  const row = await prisma.whatsAppConnection.findUnique({ where: { userId } });
  const decrypted = decryptWhatsAppToken(row?.accessTokenEnc);

  if (row?.status === "CONNECTED" && decrypted) {
    return {
      accessToken: decrypted,
      phoneNumberId: row.phoneNumberId,
      wabaId: row.wabaId,
      source: row.connectedVia === "platform_env" ? "platform_env" : "embedded_signup",
    };
  }

  if (row?.connectedVia === "embedded_signup") {
    return {
      accessToken: null,
      phoneNumberId: row.phoneNumberId,
      wabaId: row.wabaId,
      source: "embedded_signup",
    };
  }

  if (!isLiveWhatsAppCloudEnabled()) {
    return {
      accessToken: null,
      phoneNumberId: row?.phoneNumberId ?? null,
      wabaId: row?.wabaId ?? null,
      source: "mock",
    };
  }

  const envToken = envWhatsAppToken();
  if (envToken && (row?.connectedVia === "platform_env" || row?.status === "CONNECTED")) {
    return {
      accessToken: envToken,
      phoneNumberId: row?.phoneNumberId || getConfiguredPhoneNumberId(),
      wabaId: row?.wabaId || getConfiguredWabaId() || null,
      source: "platform_env",
    };
  }

  return {
    accessToken: envToken || null,
    phoneNumberId: row?.phoneNumberId || null,
    wabaId: row?.wabaId || null,
    source: envToken ? "platform_env" : "mock",
  };
}

export async function resolveWhatsAppCredentialsForConversation(conversationId: string) {
  const conversation = await prisma.whatsAppConversation.findUnique({
    where: { id: conversationId },
    select: { userId: true },
  });
  if (!conversation) {
    return {
      accessToken: null,
      phoneNumberId: null,
      wabaId: null,
      source: "mock" as const,
    };
  }
  return resolveWhatsAppCredentials(conversation.userId);
}
