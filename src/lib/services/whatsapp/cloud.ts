/**
 * WhatsApp Cloud API adapter — mock by default; live Graph when configured.
 * Module M06: send text/template, webhook signature verify.
 */

import crypto from "crypto";

export type CloudSendResult = {
  providerMessageId: string;
  deliveryStatus: "queued" | "sent" | "failed";
  mock: boolean;
  errorMessage?: string;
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

export type PhoneNumberProfile = {
  id: string;
  displayPhoneNumber: string | null;
  verifiedName: string | null;
  qualityRating: string | null;
  status: string | null;
};

export function getWhatsAppGraphVersion() {
  return (process.env.WHATSAPP_GRAPH_VERSION || "v27.0").trim();
}

const GRAPH_VERSION = getWhatsAppGraphVersion();

function env(name: string) {
  return (process.env[name] || "").trim();
}

function graphUrl(path: string) {
  const clean = path.replace(/^\//, "");
  return `https://graph.facebook.com/${GRAPH_VERSION}/${clean}`;
}

export function isMockWhatsAppEnabled() {
  return env("USE_MOCK_WHATSAPP") !== "false";
}

export function hasLiveWhatsAppCredentials() {
  // Token + phone number ID enable Graph sends. App secret is required for webhook HMAC only.
  return Boolean(env("WHATSAPP_TOKEN") && env("WHATSAPP_PHONE_NUMBER_ID"));
}

export function getFacebookAppId() {
  return env("NEXT_PUBLIC_FACEBOOK_APP_ID") || env("FACEBOOK_APP_ID") || env("WHATSAPP_APP_ID");
}

export function getWhatsAppEmbeddedConfigId() {
  return env("NEXT_PUBLIC_WHATSAPP_CONFIG_ID") || env("WHATSAPP_CONFIG_ID");
}

export function hasEmbeddedSignupConfig() {
  return Boolean(getFacebookAppId() && env("WHATSAPP_APP_SECRET") && getWhatsAppEmbeddedConfigId());
}

export function hasWhatsAppAppSecret() {
  return Boolean(env("WHATSAPP_APP_SECRET"));
}

export function isLiveWhatsAppCloudEnabled() {
  return (
    !isMockWhatsAppEnabled() &&
    (hasLiveWhatsAppCredentials() || hasEmbeddedSignupConfig())
  );
}

export function envWhatsAppToken() {
  return env("WHATSAPP_TOKEN");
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
  return env("WHATSAPP_BUSINESS_ACCOUNT_ID") || "";
}

/** Approved follow-up template name. Empty = none configured (outside-24h sends must be held). */
export function getFollowupTemplateName() {
  return env("WHATSAPP_TEMPLATE_FOLLOWUP");
}

export function getFollowupTemplateLanguage() {
  return env("WHATSAPP_TEMPLATE_LANGUAGE") || "en_US";
}

function mockMessageId(prefix: string) {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`;
}

/** Meta X-Hub-Signature-256; in mock mode accepts unsigned or mock-signed payloads. */
export function verifyWebhookSignature(rawBody: string, signatureHeader: string | null): boolean {
  if (isLiveWhatsAppCloudEnabled()) {
    if (!hasWhatsAppAppSecret()) {
      // Fail closed in live mode without app secret — unsigned POSTs would be forgeable.
      return false;
    }
  }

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

export async function fetchPhoneNumberProfile(
  phoneNumberId?: string,
  accessToken?: string | null
): Promise<PhoneNumberProfile | null> {
  if (!isLiveWhatsAppCloudEnabled()) return null;
  const id = phoneNumberId || getConfiguredPhoneNumberId();
  const token = (accessToken || env("WHATSAPP_TOKEN")).trim();
  if (!token || !id) return null;
  const res = await fetch(
    graphUrl(
      `${id}?fields=display_phone_number,verified_name,quality_rating,status,messaging_limit_tier`
    ),
    { headers: { Authorization: `Bearer ${token}` } }
  );
  const data = (await res.json().catch(() => ({}))) as {
    id?: string;
    display_phone_number?: string;
    verified_name?: string;
    quality_rating?: string;
    status?: string;
    error?: { message?: string };
  };
  if (!res.ok || !data.id) return null;
  return {
    id: data.id,
    displayPhoneNumber: data.display_phone_number || null,
    verifiedName: data.verified_name || null,
    qualityRating: data.quality_rating || null,
    status: data.status || null,
  };
}

export async function listMessageTemplates(wabaId?: string, accessToken?: string | null) {
  const id = (wabaId || getConfiguredWabaId()).trim();
  if (!isLiveWhatsAppCloudEnabled()) {
    return [
      {
        name: "campaignly_demo_offer",
        status: "APPROVED",
        language: "en_US",
        category: "MARKETING",
        body: "Hi {{1}}, we have a special offer for you: {{2}}",
        parameterCount: 2,
        headerFormat: "",
        headerHasVariables: false,
        unsupportedComponents: false,
      },
    ];
  }
  if (!id) return [];
  const token = (accessToken || env("WHATSAPP_TOKEN")).trim();
  if (!token) return [];
  const res = await fetch(
    graphUrl(`${id}/message_templates?limit=100&fields=name,status,language,category,components`),
    { headers: { Authorization: `Bearer ${token}` } }
  );
  const data = (await res.json().catch(() => ({}))) as {
    data?: Array<{
      name: string;
      status: string;
      language: string;
      category?: string;
      components?: Array<{ type?: string; text?: string; format?: string }>;
    }>;
  };
  if (!res.ok) return [];
  return (data.data || []).map((template) => {
    const body = template.components?.find((component) => component.type === "BODY")?.text || "";
    const header = template.components?.find((component) => component.type === "HEADER");
    const indexes = Array.from(body.matchAll(/\{\{(\d+)\}\}/g), (match) => Number(match[1]));
    return {
      name: template.name,
      status: template.status,
      language: template.language,
      category: template.category || "",
      body,
      parameterCount: indexes.length ? Math.max(...indexes) : 0,
      headerFormat: header?.format || "",
      headerHasVariables: Boolean(header?.text && /\{\{\d+\}\}/.test(header.text)),
      unsupportedComponents: (template.components || []).some((component) => !["BODY", "HEADER", "FOOTER"].includes(component.type || "")),
    };
  });
}

export async function sendCloudText(params: {
  toPhone: string;
  body: string;
  phoneNumberId?: string;
  accessToken?: string | null;
}): Promise<CloudSendResult> {
  if (!isLiveWhatsAppCloudEnabled()) {
    return {
      providerMessageId: mockMessageId("wamid.mock"),
      deliveryStatus: "sent",
      mock: true,
    };
  }

  const phoneNumberId = params.phoneNumberId || getConfiguredPhoneNumberId();
  const token = (params.accessToken || env("WHATSAPP_TOKEN")).trim();
  const to = params.toPhone.replace(/\D/g, "");
  if (!to) {
    return {
      providerMessageId: mockMessageId("wamid.fail"),
      deliveryStatus: "failed",
      mock: false,
      errorMessage: "missing_recipient_phone",
    };
  }
  if (!token || !phoneNumberId) {
    return {
      providerMessageId: mockMessageId("wamid.fail"),
      deliveryStatus: "failed",
      mock: false,
      errorMessage: "whatsapp_credentials_missing",
    };
  }

  const res = await fetch(graphUrl(`${phoneNumberId}/messages`), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "text",
      text: { body: params.body, preview_url: false },
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    messages?: Array<{ id?: string }>;
    error?: { message?: string; code?: number; error_data?: { details?: string } };
  };

  if (!res.ok) {
    return {
      providerMessageId: mockMessageId("wamid.fail"),
      deliveryStatus: "failed",
      mock: false,
      errorMessage:
        data.error?.error_data?.details ||
        data.error?.message ||
        `graph_http_${res.status}`,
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
  accessToken?: string | null;
}): Promise<CloudSendResult> {
  if (!isLiveWhatsAppCloudEnabled()) {
    return {
      providerMessageId: mockMessageId("wamid.tpl"),
      deliveryStatus: "sent",
      mock: true,
    };
  }

  const phoneNumberId = params.phoneNumberId || getConfiguredPhoneNumberId();
  const token = (params.accessToken || env("WHATSAPP_TOKEN")).trim();
  const to = params.toPhone.replace(/\D/g, "");
  if (!to) {
    return {
      providerMessageId: mockMessageId("wamid.tplfail"),
      deliveryStatus: "failed",
      mock: false,
      errorMessage: "missing_recipient_phone",
    };
  }
  if (!token || !phoneNumberId) {
    return {
      providerMessageId: mockMessageId("wamid.tplfail"),
      deliveryStatus: "failed",
      mock: false,
      errorMessage: "whatsapp_credentials_missing",
    };
  }

  const components =
    params.bodyParams && params.bodyParams.length > 0
      ? [
          {
            type: "body",
            parameters: params.bodyParams.map((text) => ({ type: "text", text })),
          },
        ]
      : undefined;

  const res = await fetch(graphUrl(`${phoneNumberId}/messages`), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: {
        name: params.templateName,
        language: { code: params.languageCode || getFollowupTemplateLanguage() },
        ...(components ? { components } : {}),
      },
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    messages?: Array<{ id?: string }>;
    error?: { message?: string; error_data?: { details?: string } };
  };

  if (!res.ok) {
    return {
      providerMessageId: mockMessageId("wamid.tplfail"),
      deliveryStatus: "failed",
      mock: false,
      errorMessage:
        data.error?.error_data?.details ||
        data.error?.message ||
        `graph_http_${res.status}`,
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
        id: getConfiguredWabaId() || "waba_demo",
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
