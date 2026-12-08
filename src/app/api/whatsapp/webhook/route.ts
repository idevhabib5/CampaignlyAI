export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { jsonError, jsonOk } from "@/lib/api";
import {
  getWhatsAppVerifyToken,
  processWebhookInbound,
} from "@/lib/services/whatsapp";

/** Meta webhook verification challenge (FR-049). */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");

  if (mode === "subscribe" && token === getWhatsAppVerifyToken() && challenge) {
    return new Response(challenge, {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  }

  return jsonError("Forbidden", 403);
}

/** Inbound messages + delivery status (signature + dedupe). */
export async function POST(req: Request) {
  const rawBody = await req.text();
  const signature =
    req.headers.get("x-hub-signature-256") || req.headers.get("X-Hub-Signature-256");

  const result = await processWebhookInbound(rawBody, signature);
  if (!result.ok) {
    return jsonError(result.error, result.status);
  }

  return jsonOk({ received: true, handled: result.handled });
}
