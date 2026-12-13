/**
 * M10 FE-06 / FR-079 / FR-080 checklist (static + optional live probes).
 * Run: node scripts/check-rbac-tenant.mjs
 *
 * Live probes (optional):
 *   OWNER_TOKEN=... ADMIN_TOKEN=... BASE_URL=http://localhost:3000 node scripts/check-rbac-tenant.mjs
 */

import { readdirSync, readFileSync, statSync } from "fs";
import { join } from "path";

const API_ROOT = join(process.cwd(), "src", "app", "api");

const PUBLIC_OR_SPECIAL = new Set([
  "auth/route.ts",
  "auth/google/route.ts",
  "auth/google/callback/route.ts",
  "auth/session/route.ts",
  "marketing/route.ts",
  "whatsapp/webhook/route.ts",
]);

function walk(dir, base = "") {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const rel = base ? `${base}/${name}` : name;
    if (statSync(full).isDirectory()) out.push(...walk(full, rel));
    else if (name === "route.ts") out.push(rel);
  }
  return out;
}

const routes = walk(API_ROOT);
let gaps = 0;

console.log("=== Protected API session audit ===\n");
for (const rel of routes) {
  if (PUBLIC_OR_SPECIAL.has(rel)) {
    console.log(`  [public/special] ${rel}`);
    continue;
  }
  const src = readFileSync(join(API_ROOT, rel), "utf8");
  const hasSession = /requireSession\s*\(/.test(src);
  const hasAdmin = /requireAdmin\s*\(/.test(src);
  const isAdminRoute = rel.startsWith("admin/");
  if (isAdminRoute && !hasAdmin) {
    console.log(`  [GAP] ${rel} — admin route missing requireAdmin`);
    gaps += 1;
  } else if (!isAdminRoute && !hasSession && !hasAdmin) {
    console.log(`  [GAP] ${rel} — missing requireSession/requireAdmin`);
    gaps += 1;
  } else {
    console.log(`  [ok] ${rel} (${hasAdmin ? "admin" : "session"})`);
  }
}

console.log("\n=== Expected denial (manual/live) ===");
console.log("  OWNER JWT → GET /api/admin → 403");
console.log("  Unauthed → GET /api/notifications → 401");
console.log("  markAll PATCH only updates rows where userId = session.id");

const base = process.env.BASE_URL || "http://localhost:3000";
const ownerToken = process.env.OWNER_TOKEN;
const adminToken = process.env.ADMIN_TOKEN;

async function probe(label, path, token) {
  try {
    const res = await fetch(`${base}${path}`, {
      headers: token ? { Cookie: `campaignly_session=${token}` } : {},
    });
    console.log(`  ${label}: ${res.status}`);
    return res.status;
  } catch (e) {
    console.log(`  ${label}: skipped (${e.message})`);
    return null;
  }
}

if (ownerToken || adminToken) {
  console.log("\n=== Live probes ===");
  if (ownerToken) {
    const status = await probe("OWNER → /api/admin", "/api/admin", ownerToken);
    if (status !== null && status !== 403) {
      console.log("  [GAP] OWNER should receive 403 on /api/admin");
      gaps += 1;
    }
  }
  if (adminToken) {
    await probe("ADMIN → /api/admin", "/api/admin", adminToken);
  }
  await probe("Unauthed → /api/notifications", "/api/notifications", null);
}

console.log(gaps ? `\nFAILED: ${gaps} gap(s)` : "\nPASSED: no static RBAC gaps");
process.exit(gaps ? 1 : 0);
