/**
 * WhatsApp Cloud API adapter — mock by default; live Graph when configured.
 * Module M06: send text/template, webhook signature verify.
 */

import crypto from "crypto";

export type CloudSendResult = {
  providerMessageId: string;
  deliveryStatus: "queued" | "sent" | "failed";
  mock: boolean;
};

export type ParsedInboundMessage = {
  providerMessageId: string;
  from: string;
  text: string;
  timestamp: number;
  phoneNumberId: string;
  displayNumber?: string;
};

export type ParsedStatusUpdate = {
  providerMessageId: string;
  status: "sent" | "delivered" | "read" | "failed";
  timestamp: number;
  phoneNumberId?: string;
};

function env(name: string) {
  return (process.env[name] || "").trim();
}

export function isMockWhatsAppEnabled() {
  return env("USE_MOCK_WHATSAPP") !== "false";
}

export function hasLiveWhatsAppCredentials() {
  // Token + phone number ID enable Graph sends. App secret is required for webhook HMAC only.
  return Boolean(env("WHATSAPP_TOKEN") && env("WHATSAPP_PHONE_NUMBER_ID"));
}

export function hasWhatsAppAppSecret() {
  return Boolean(env("WHATSAPP_APP_SECRET"));
}

export function isLiveWhatsAppCloudEnabled() {
  return !isMockWhatsAppEnabled() && hasLiveWhatsAppCredentials();
}

export function getWhatsAppVerifyToken() {
  return env("WHATSAPP_VERIFY_TOKEN") || "campaignly-wa-verify";
}

export function getConfiguredPhoneNumberId() {
  return env("WHATSAPP_PHONE_NUMBER_ID") || "phone_demo_1001";
}

export function getConfiguredDisplayNumber() {
  return env("WHATSAPP_DISPLAY_NUMBER") || "+15550001111";
}

export function getConfiguredWabaId() {
  return env("WHATSAPP_BUSINESS_ACCOUNT_ID") || "waba_demo_1001";
}

function mockMessageId(prefix: string) {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`;
}

/** Meta X-Hub-Signature-256; in mock mode accepts unsigned or mock-signed payloads. */
export function verifyWebhookSignature(rawBody: string, signatureHeader: string | null): boolean {
  const secret = env("WHATSAPP_APP_SECRET") || "mock_whatsapp_app_secret";

  if (isMockWhatsAppEnabled() && !isLiveWhatsAppCloudEnabled()) {
    if (!signatureHeader) return true;
    if (signatureHeader === "sha256=mock" || signatureHeader.startsWith("sha256=mock_")) return true;
  }

  if (!signatureHeader?.startsWith("sha256=")) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  const provided = signatureHeader.slice("sha256=".length);
  try {
    return crypto.timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(provided, "hex"));
  } catch {
    return false;
  }
}

export function signWebhookBody(rawBody: string): string {
  const secret = env("WHATSAPP_APP_SECRET") || "mock_whatsapp_app_secret";
  const digest = crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  return `sha256=${digest}`;
}

export async function sendCloudText(params: {
  toPhone: string;
  body: string;
  phoneNumberId?: string;
}): Promise<CloudSendResult> {
  if (!isLiveWhatsAppCloudEnabled()) {
    return {
      providerMessageId: mockMessageId("wamid.mock"),
      deliveryStatus: "sent",
      mock: true,
    };
  }

  const phoneNumberId = params.phoneNumberId || getConfiguredPhoneNumberId();
  const token = env("WHATSAPP_TOKEN");
  const res = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: params.toPhone.replace(/\D/g, ""),
      type: "text",
      text: { body: params.body },
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    messages?: Array<{ id?: string }>;
    error?: { message?: string };
  };

  if (!res.ok) {
    return {
      providerMessageId: mockMessageId("wamid.fail"),
      deliveryStatus: "failed",
      mock: false,
    };
  }

  return {
    providerMessageId: data.messages?.[0]?.id || mockMessageId("wamid.live"),
    deliveryStatus: "sent",
    mock: false,
  };
}

export async function sendCloudTemplate(params: {
  toPhone: string;
  templateName: string;
  languageCode?: string;
  bodyParams?: string[];
  phoneNumberId?: string;
}): Promise<CloudSendResult> {
  if (!isLiveWhatsAppCloudEnabled()) {
    return {
      providerMessageId: mockMessageId("wamid.tpl"),
      deliveryStatus: "sent",
      mock: true,
    };
  }

  const phoneNumberId = params.phoneNumberId || getConfiguredPhoneNumberId();
  const token = env("WHATSAPP_TOKEN");
  const components =
    params.bodyParams && params.bodyParams.length > 0
      ? [
          {
            type: "body",
            parameters: params.bodyParams.map((text) => ({ type: "text", text })),
          },
        ]
      : undefined;

  const res = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: params.toPhone.replace(/\D/g, ""),
      type: "template",
      template: {
        name: params.templateName,
        language: { code: params.languageCode || "en_US" },
        ...(components ? { components } : {}),
      },
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    messages?: Array<{ id?: string }>;
  };

  if (!res.ok) {
    return {
      providerMessageId: mockMessageId("wamid.tplfail"),
      deliveryStatus: "failed",
      mock: false,
    };
  }

  return {
    providerMessageId: data.messages?.[0]?.id || mockMessageId("wamid.tpl"),
    deliveryStatus: "sent",
    mock: false,
  };
}

/** Normalize phone for matching (+ digits only). */
export function normalizePhone(phone: string | null | undefined): string {
  if (!phone) return "";
  const digits = phone.replace(/\D/g, "");
  return digits ? `+${digits}` : "";
}

export function phonesMatch(a: string | null | undefined, b: string | null | undefined): boolean {
  const na = normalizePhone(a).replace(/^\+/, "");
  const nb = normalizePhone(b).replace(/^\+/, "");
  if (!na || !nb) return false;
  return na === nb || na.endsWith(nb) || nb.endsWith(na);
}

export function parseWebhookPayload(body: unknown): {
  messages: ParsedInboundMessage[];
  statuses: ParsedStatusUpdate[];
} {
  const messages: ParsedInboundMessage[] = [];
  const statuses: ParsedStatusUpdate[] = [];
  const root = body as {
    entry?: Array<{
      changes?: Array<{
        value?: {
          metadata?: { phone_number_id?: string; display_phone_number?: string };
          messages?: Array<{
            id?: string;
            from?: string;
            timestamp?: string;
            type?: string;
            text?: { body?: string };
          }>;
          statuses?: Array<{
            id?: string;
            status?: string;
            timestamp?: string;
          }>;
        };
      }>;
    }>;
  };

  for (const entry of root.entry || []) {
    for (const change of entry.changes || []) {
      const value = change.value;
      if (!value) continue;
      const phoneNumberId = value.metadata?.phone_number_id || "";
      const displayNumber = value.metadata?.display_phone_number;

      for (const msg of value.messages || []) {
        if (!msg.id || !msg.from) continue;
        const text =
          msg.type === "text" ? msg.text?.body || "" : `[${msg.type || "unsupported"} message]`;
        messages.push({
          providerMessageId: msg.id,
          from: msg.from.startsWith("+") ? msg.from : `+${msg.from}`,
          text,
          timestamp: Number(msg.timestamp || Date.now() / 1000) * 1000,
          phoneNumberId,
          displayNumber,
        });
      }

      for (const st of value.statuses || []) {
        if (!st.id || !st.status) continue;
        const mapped =
          st.status === "delivered" || st.status === "read" || st.status === "failed"
            ? st.status
            : "sent";
        statuses.push({
          providerMessageId: st.id,
          status: mapped,
          timestamp: Number(st.timestamp || Date.now() / 1000) * 1000,
          phoneNumberId,
        });
      }
    }
  }

  return { messages, statuses };
}

export function buildMockInboundWebhook(params: {
  from: string;
  text: string;
  phoneNumberId?: string;
  providerMessageId?: string;
}) {
  const id = params.providerMessageId || mockMessageId("wamid.in");
  return {
    object: "whatsapp_business_account",
    entry: [
      {
        id: getConfiguredWabaId(),
        changes: [
          {
            value: {
              messaging_product: "whatsapp",
              metadata: {
                display_phone_number: getConfiguredDisplayNumber(),
                phone_number_id: params.phoneNumberId || getConfiguredPhoneNumberId(),
              },
              contacts: [{ wa_id: params.from.replace(/\D/g, ""), profile: { name: "Lead" } }],
              messages: [
                {
                  from: params.from.replace(/\D/g, ""),
                  id,
                  timestamp: String(Math.floor(Date.now() / 1000)),
                  type: "text",
                  text: { body: params.text },
                },
              ],
            },
            field: "messages",
          },
        ],
      },
    ],
  };
}
