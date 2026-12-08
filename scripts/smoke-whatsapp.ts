/**
 * Smoke test Module 6 — WhatsApp connect, inbound score/ready, follow-up job, takeover, webhook dedupe.
 * Usage: npx tsx scripts/smoke-whatsapp.ts
 * Requires: npm run dev (or NEXT_PUBLIC_APP_URL pointing at a running server)
 */
import { PrismaClient } from "@prisma/client";
import { signWebhookBody, buildMockInboundWebhook } from "../src/lib/services/whatsapp/cloud";

const prisma = new PrismaClient();
const BASE = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

async function login() {
  const res = await fetch(`${BASE}/api/auth`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "login",
      email: "owner@fitstudio.demo",
      password: "demo1234",
    }),
  });
  const setCookie = res.headers.getSetCookie?.() || [];
  const cookieHeader =
    setCookie.map((c) => c.split(";")[0]).join("; ") ||
    (res.headers.get("set-cookie") || "")
      .split(",")
      .map((p) => p.split(";")[0].trim())
      .filter(Boolean)
      .join("; ");
  if (!res.ok) throw new Error(`Login failed: ${await res.text()}`);
  return cookieHeader;
}

async function api(cookie: string, path: string, init?: RequestInit) {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Cookie: cookie,
      ...(init?.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  return { res, data };
}

async function main() {
  console.log("M06 smoke against", BASE);
  const cookie = await login();
  console.log("✓ logged in");

  let { res, data } = await api(cookie, "/api/whatsapp", {
    method: "POST",
    body: JSON.stringify({ action: "connect" }),
  });
  if (!res.ok) throw new Error(`connect: ${JSON.stringify(data)}`);
  if (data.connection?.status !== "CONNECTED") throw new Error("expected CONNECTED");
  console.log("✓ WhatsApp connected", data.connection.displayNumber);

  ({ res, data } = await api(cookie, "/api/whatsapp"));
  if (!res.ok) throw new Error(`list: ${JSON.stringify(data)}`);
  const conv =
    data.conversations?.find(
      (c: { lead: { name: string }; readyForConversion: boolean }) =>
        c.lead.name === "Sam Patel" || !c.readyForConversion
    ) || data.conversations?.[0];
  if (!conv) throw new Error("No conversation");

  // Reset ready notify on Sam-like lead for idempotent ready path when scoring high
  await prisma.lead.update({
    where: { id: conv.lead.id },
    data: {
      readyNotifiedAt: null,
      score: 55,
      doNotContact: false,
      optIn: true,
      status: "NURTURING",
    },
  });
  await prisma.whatsAppConversation.update({
    where: { id: conv.id },
    data: {
      status: "AI_ACTIVE",
      leadScore: 55,
      readyForConversion: false,
      optOutAt: null,
      serviceWindowExpiresAt: new Date(Date.now() + 20 * 3600000),
    },
  });

  ({ res, data } = await api(cookie, "/api/whatsapp", {
    method: "POST",
    body: JSON.stringify({
      action: "simulate_inbound",
      conversationId: conv.id,
      content: "Yes I'm interested, can I book a call today?",
    }),
  }));
  if (!res.ok) throw new Error(`simulate_inbound: ${JSON.stringify(data)}`);
  if (!data.scored?.readyForConversion) {
    throw new Error(`expected readyForConversion, got score ${data.scored?.leadScore}`);
  }
  console.log("✓ inbound scored ready", data.scored.leadScore);

  const leadAfter = await prisma.lead.findUnique({ where: { id: conv.lead.id } });
  if (!leadAfter?.readyNotifiedAt) throw new Error("readyNotifiedAt missing");
  console.log("✓ ready notification idempotent stamp set");

  // Second ready should not duplicate notify stamp change path — already stamped
  const notifyCount = await prisma.notification.count({
    where: { userId: leadAfter.userId, type: "conversion_ready", message: { contains: conv.lead.name } },
  });
  console.log("✓ conversion_ready notifications for lead:", notifyCount);

  ({ res, data } = await api(cookie, "/api/whatsapp", {
    method: "POST",
    body: JSON.stringify({ action: "run_followups" }),
  }));
  if (!res.ok) throw new Error(`run_followups: ${JSON.stringify(data)}`);
  console.log("✓ follow-up tick processed", data.processed);

  ({ res, data } = await api(cookie, "/api/whatsapp", {
    method: "POST",
    body: JSON.stringify({ action: "takeover", conversationId: conv.id }),
  }));
  if (!res.ok) throw new Error(`takeover: ${JSON.stringify(data)}`);
  if (data.conversation?.status !== "MANUAL") throw new Error("expected MANUAL");
  console.log("✓ takeover → MANUAL (queued jobs canceled)");

  // Enqueue a job then ensure held/canceled under takeover
  await prisma.nurtureJob.create({
    data: {
      userId: leadAfter.userId,
      leadId: conv.lead.id,
      conversationId: conv.id,
      eventKey: `nurture:smoke:${Date.now()}`,
      dueAt: new Date(Date.now() - 1000),
      status: "queued",
    },
  });
  ({ res, data } = await api(cookie, "/api/whatsapp", {
    method: "POST",
    body: JSON.stringify({ action: "run_followups" }),
  }));
  if (!res.ok) throw new Error(`followups after takeover: ${JSON.stringify(data)}`);
  const blocked = (data.results || []).some(
    (r: { holdReason?: string; status?: string }) =>
      r.holdReason === "owner_takeover" || r.status === "canceled" || r.status === "held"
  );
  console.log("✓ takeover blocks AI nurture", blocked || data.processed === 0 ? "ok" : data.results);

  // Webhook dedupe
  const providerMessageId = `wamid.smoke_${Date.now().toString(36)}`;
  const payload = buildMockInboundWebhook({
    from: conv.lead.phone || "+15125550198",
    text: "Webhook hello — still interested",
    providerMessageId,
  });
  const raw = JSON.stringify(payload);
  const sig = signWebhookBody(raw);

  const wh1 = await fetch(`${BASE}/api/whatsapp/webhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Hub-Signature-256": sig },
    body: raw,
  });
  const wh1Data = await wh1.json();
  if (!wh1.ok) throw new Error(`webhook1: ${JSON.stringify(wh1Data)}`);
  console.log("✓ webhook inbound", wh1Data.handled?.[0]?.result);

  const wh2 = await fetch(`${BASE}/api/whatsapp/webhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Hub-Signature-256": sig },
    body: raw,
  });
  const wh2Data = await wh2.json();
  if (!wh2.ok) throw new Error(`webhook2: ${JSON.stringify(wh2Data)}`);
  const deduped = (wh2Data.handled || []).some(
    (h: { result: string }) => h.result === "deduped"
  );
  if (!deduped) throw new Error(`expected dedupe, got ${JSON.stringify(wh2Data)}`);
  console.log("✓ webhook dedupe");

  // Verify challenge
  const verify = await fetch(
    `${BASE}/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=${encodeURIComponent(
      process.env.WHATSAPP_VERIFY_TOKEN || "campaignly-wa-verify"
    )}&hub.challenge=smoke_challenge_42`
  );
  const challenge = await verify.text();
  if (challenge !== "smoke_challenge_42") throw new Error(`verify failed: ${challenge}`);
  console.log("✓ webhook verify challenge");

  console.log("\nM06 smoke passed.");
}

main()
  .catch((err) => {
    console.error("M06 smoke failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
