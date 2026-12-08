/**
 * Validate live WhatsApp Cloud credentials from .env (no chat paste).
 * Usage: npx tsx scripts/test-whatsapp-live.ts
 * Optional send: WHATSAPP_TEST_TO=15551234567 npx tsx scripts/test-whatsapp-live.ts
 */
import fs from "fs";
import path from "path";

function loadEnvFile() {
  const envPath = path.join(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

loadEnvFile();

const token = (process.env.WHATSAPP_TOKEN || "").trim();
const phoneNumberId = (process.env.WHATSAPP_PHONE_NUMBER_ID || "").trim();
const wabaId = (process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || "").trim();
const testTo = (process.env.WHATSAPP_TEST_TO || "").replace(/\D/g, "");

async function graph(path: string, init?: RequestInit) {
  const version = (process.env.WHATSAPP_GRAPH_VERSION || "v25.0").trim();
  const res = await fetch(`https://graph.facebook.com/${version}/${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

async function main() {
  console.log("WhatsApp live credential check");
  console.log("USE_MOCK_WHATSAPP =", process.env.USE_MOCK_WHATSAPP);
  console.log("phoneNumberId =", phoneNumberId || "(missing)");
  console.log("wabaId =", wabaId || "(missing)");
  console.log("token length =", token.length);
  console.log("app secret set =", Boolean((process.env.WHATSAPP_APP_SECRET || "").trim()));

  if (!token || !phoneNumberId) {
    throw new Error("WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID required");
  }

  const phone = await graph(
    `${phoneNumberId}?fields=display_phone_number,verified_name,quality_rating,code_verification_status`
  );
  if (!phone.ok) {
    console.error("✗ phone lookup failed", phone.status, phone.data);
    process.exitCode = 1;
    return;
  }
  console.log("✓ phone number", phone.data);

  if (wabaId) {
    const templates = await graph(
      `${wabaId}/message_templates?limit=10&fields=name,status,language`
    );
    if (!templates.ok) {
      console.warn("⚠ templates list failed", templates.status, templates.data);
    } else {
      const rows = (templates.data as { data?: Array<{ name: string; status: string; language: string }> })
        .data || [];
      console.log(`✓ templates (${rows.length})`);
      for (const t of rows.slice(0, 10)) {
        console.log(`  - ${t.name} [${t.language}] ${t.status}`);
      }
    }
  }

  if (!testTo) {
    console.log("\nSkip send (set WHATSAPP_TEST_TO to a number allowed in Meta test recipients).");
    console.log("Example: WHATSAPP_TEST_TO=923001234567 npx tsx scripts/test-whatsapp-live.ts");
    return;
  }

  const send = await graph(`${phoneNumberId}/messages`, {
    method: "POST",
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: testTo,
      type: "text",
      text: {
        body: "Campaignly.AI live WhatsApp test — Cloud API credentials OK.",
      },
    }),
  });

  if (!send.ok) {
    console.error("✗ send failed", send.status, send.data);
    process.exitCode = 1;
    return;
  }
  console.log("✓ sent", send.data);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
