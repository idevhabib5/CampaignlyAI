/**
 * WhatsApp Embedded Signup — exchange the short-lived code, subscribe the WABA,
 * register the phone, and store an encrypted business token on the connection.
 */

import crypto from "crypto";
import { prisma } from "@/lib/db";
import {
  fetchPhoneNumberProfile,
  getFacebookAppId,
  getFollowupTemplateName,
  getWhatsAppGraphVersion,
  hasEmbeddedSignupConfig,
  isLiveWhatsAppCloudEnabled,
  listMessageTemplates,
} from "./cloud";
import { encryptWhatsAppToken, tokenPreview } from "./token-crypto";

function env(name: string) {
  return (process.env[name] || "").trim();
}

function graphUrl(path: string, query?: Record<string, string>) {
  const clean = path.replace(/^\//, "");
  const url = new URL(`https://graph.facebook.com/${getWhatsAppGraphVersion()}/${clean}`);
  if (query) {
    for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
  }
  return url.toString();
}

type GraphError = { error?: { message?: string; code?: number; error_data?: { details?: string } } };

async function readGraph<T>(res: Response): Promise<T & GraphError> {
  return (await res.json().catch(() => ({}))) as T & GraphError;
}

function graphMessage(data: GraphError, fallback: string) {
  return data.error?.error_data?.details || data.error?.message || fallback;
}

export function isEmbeddedSignupEnabled() {
  return isLiveWhatsAppCloudEnabled() && hasEmbeddedSignupConfig();
}

async function exchangeSignupCode(code: string) {
  const appId = getFacebookAppId();
  const appSecret = env("WHATSAPP_APP_SECRET");
  if (!appId || !appSecret) {
    throw new Error("WhatsApp Embedded Signup is not configured.");
  }

  const res = await fetch(
    graphUrl("oauth/access_token", {
      client_id: appId,
      client_secret: appSecret,
      code,
    })
  );
  const data = await readGraph<{ access_token?: string; expires_in?: number }>(res);
  if (!res.ok || !data.access_token) {
    throw new Error(graphMessage(data, "Could not exchange the Embedded Signup code."));
  }
  return {
    accessToken: data.access_token,
    expiresAt:
      typeof data.expires_in === "number" && data.expires_in > 0
        ? new Date(Date.now() + data.expires_in * 1000)
        : null,
  };
}

async function debugBusinessToken(accessToken: string) {
  const appId = getFacebookAppId();
  const appSecret = env("WHATSAPP_APP_SECRET");
  if (!appId || !appSecret) return null;
  const appToken = `${appId}|${appSecret}`;
  const res = await fetch(
    graphUrl("debug_token", {
      input_token: accessToken,
      access_token: appToken,
    })
  );
  const data = await readGraph<{
    data?: {
      is_valid?: boolean;
      granular_scopes?: Array<{ scope?: string; target_ids?: string[] }>;
    };
  }>(res);
  if (!res.ok) return null;
  return data.data || null;
}

async function subscribeWaba(wabaId: string, accessToken: string) {
  const res = await fetch(graphUrl(`${wabaId}/subscribed_apps`), {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await readGraph<{ success?: boolean }>(res);
  if (!res.ok || data.success === false) {
    throw new Error(graphMessage(data, "Could not subscribe the WhatsApp Business Account to webhooks."));
  }
}

async function registerPhone(phoneNumberId: string, accessToken: string) {
  const pin = String(crypto.randomInt(100000, 999999));
  const res = await fetch(graphUrl(`${phoneNumberId}/register`), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ messaging_product: "whatsapp", pin }),
  });
  const data = await readGraph<{ success?: boolean }>(res);
  if (res.ok && data.success !== false) return;
  const message = graphMessage(data, "Could not register the WhatsApp phone number.").toLowerCase();
  if (
    message.includes("already") ||
    message.includes("registered") ||
    message.includes("coexistence")
  ) {
    return;
  }
  throw new Error(graphMessage(data, "Could not register the WhatsApp phone number."));
}

export async function completeEmbeddedSignup(params: {
  userId: string;
  code: string;
  wabaId: string;
  phoneNumberId: string;
  onboardingMode: "cloud_api" | "coexistence";
  sessionEvent: "FINISH" | "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING" | "FINISH_ONLY_WABA";
  isOnBusinessApp: boolean;
}) {
  if (!isEmbeddedSignupEnabled()) {
    throw new Error("WhatsApp Embedded Signup is not configured.");
  }

  const code = params.code.trim();
  const wabaId = params.wabaId.trim();
  const phoneNumberId = params.phoneNumberId.trim();
  if (!code || !wabaId || !phoneNumberId) {
    throw new Error("Embedded Signup did not return a code, WABA ID, and phone number ID.");
  }
  if (
    (params.onboardingMode === "cloud_api" && params.sessionEvent === "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING") ||
    (params.onboardingMode === "coexistence" &&
      params.sessionEvent !== "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING" &&
      !params.isOnBusinessApp)
  ) {
    throw new Error("Meta completed a different WhatsApp onboarding path than the one selected.");
  }

  const taken = await prisma.whatsAppConnection.findFirst({
    where: {
      phoneNumberId,
      status: "CONNECTED",
      userId: { not: params.userId },
    },
    select: { userId: true },
  });
  if (taken) {
    throw new Error("This WhatsApp number is already connected to another Campaignly workspace.");
  }

  const exchanged = await exchangeSignupCode(code);
  const debug = await debugBusinessToken(exchanged.accessToken);
  if (debug && debug.is_valid === false) {
    throw new Error("The Embedded Signup token is not valid.");
  }

  await subscribeWaba(wabaId, exchanged.accessToken);
  // Meta has already registered a number that remains active in the WhatsApp
  // Business app. Calling /register again can break the coexistence onboarding.
  if (!params.isOnBusinessApp) {
    await registerPhone(phoneNumberId, exchanged.accessToken);
  }

  const profile = await fetchPhoneNumberProfile(phoneNumberId, exchanged.accessToken);
  const templates = await listMessageTemplates(wabaId, exchanged.accessToken);
  const followup = getFollowupTemplateName();
  const templatesReady = followup
    ? templates.some((t) => t.name === followup && t.status === "APPROVED")
    : templates.some((t) => t.status === "APPROVED");

  await prisma.whatsAppConnection.upsert({
    where: { userId: params.userId },
    create: {
      userId: params.userId,
      status: "CONNECTED",
      phoneNumberId,
      displayNumber: profile?.displayPhoneNumber || null,
      wabaId,
      tokenPreview: tokenPreview(exchanged.accessToken),
      accessTokenEnc: encryptWhatsAppToken(exchanged.accessToken),
      tokenExpiresAt: exchanged.expiresAt,
      connectedVia: "embedded_signup",
      templatesReady,
      connectedAt: new Date(),
      disconnectedAt: null,
    },
    update: {
      status: "CONNECTED",
      phoneNumberId,
      displayNumber: profile?.displayPhoneNumber || null,
      wabaId,
      tokenPreview: tokenPreview(exchanged.accessToken),
      accessTokenEnc: encryptWhatsAppToken(exchanged.accessToken),
      tokenExpiresAt: exchanged.expiresAt,
      connectedVia: "embedded_signup",
      templatesReady,
      connectedAt: new Date(),
      disconnectedAt: null,
    },
  });
}
