/**
 * Encrypt WhatsApp business tokens at rest. Never log or return plaintext to the client.
 */

import crypto from "crypto";

function encryptionKey() {
  const secret = (process.env.JWT_SECRET || "campaignly-poc-dev-secret").trim();
  return crypto.createHash("sha256").update(secret).digest();
}

export function encryptWhatsAppToken(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64url")}:${tag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

export function decryptWhatsAppToken(payload: string | null | undefined): string | null {
  if (!payload) return null;
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") return null;
  try {
    const iv = Buffer.from(parts[1], "base64url");
    const tag = Buffer.from(parts[2], "base64url");
    const encrypted = Buffer.from(parts[3], "base64url");
    const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

export function tokenPreview(token: string | null | undefined): string | null {
  const value = (token || "").trim();
  if (!value) return null;
  return `${value.slice(0, 8)}…`;
}
