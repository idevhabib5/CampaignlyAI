import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { prisma } from "./db";

export const SESSION_COOKIE_NAME = "campaignly_session";
const COOKIE_NAME = SESSION_COOKIE_NAME;

/** FR-074 — NIST-aligned minimum length, no composition rules. */
export const MIN_PASSWORD_LENGTH = 15;

/** FR-076 — 12h idle, 7d absolute. */
export const SESSION_IDLE_MS = 12 * 60 * 60 * 1000;
export const SESSION_ABSOLUTE_SECONDS = 60 * 60 * 24 * 7;
const SESSION_TOUCH_THROTTLE_MS = 5 * 60 * 1000;

function getSecret() {
  const secret = process.env.JWT_SECRET || "campaignly-poc-dev-secret";
  return new TextEncoder().encode(secret);
}

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: string;
  lastActivity?: number;
  iat?: number;
};

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

export function assertPasswordPolicy(password: string) {
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new AuthError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`, 400);
  }
}

export async function createSessionToken(user: SessionUser) {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    lastActivity: now,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt(now)
    .setExpirationTime(`${SESSION_ABSOLUTE_SECONDS}s`)
    .sign(getSecret());
}

export async function verifySessionToken(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret());
    if (!payload.id || !payload.email || !payload.role) return null;

    const lastActivity =
      typeof payload.lastActivity === "number"
        ? payload.lastActivity
        : typeof payload.iat === "number"
          ? payload.iat
          : Math.floor(Date.now() / 1000);

    const idleMs = Date.now() - lastActivity * 1000;
    if (idleMs > SESSION_IDLE_MS) {
      return null;
    }

    return {
      id: String(payload.id),
      email: String(payload.email),
      name: String(payload.name || ""),
      role: String(payload.role),
      lastActivity,
      iat: typeof payload.iat === "number" ? payload.iat : undefined,
    };
  } catch {
    return null;
  }
}

/** Only call from Route Handlers / Server Actions. */
export async function setSessionCookie(token: string) {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_ABSOLUTE_SECONDS,
  });
}

/** Only call from Route Handlers / Server Actions. */
export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

/**
 * Sliding idle window. Cookie writes only succeed in Route Handlers;
 * Server Components ignore mutation errors (Next.js restriction).
 */
export async function touchSessionIfNeeded(user: SessionUser) {
  const last = user.lastActivity || 0;
  if (Date.now() - last * 1000 < SESSION_TOUCH_THROTTLE_MS) return;
  try {
    const refreshed = await createSessionToken(user);
    await setSessionCookie(refreshed);
  } catch {
    /* RSC / layout cannot set cookies — skip touch */
  }
}

/**
 * Read-only session lookup. Safe in Server Components / layouts.
 * Does not set or clear cookies (Next.js forbids that outside Route Handlers).
 */
export async function getSession(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

/** For API Route Handlers — refreshes lastActivity when allowed. */
export async function requireSession() {
  const session = await getSession();
  if (!session) throw new AuthError("Unauthorized");

  // JWT can outlive DB rows (e.g. Vercel redeploy / db push). Reject stale sessions
  // before any FK writes (BusinessProfile, MediaAsset, etc.).
  const user = await prisma.user.findUnique({
    where: { id: session.id },
    select: { id: true },
  });
  if (!user) {
    try {
      await clearSessionCookie();
    } catch {
      /* ignore */
    }
    throw new AuthError("Session expired. Please sign in again.", 401);
  }

  await touchSessionIfNeeded(session);
  return session;
}

export async function requireAdmin() {
  const session = await requireSession();
  if (session.role !== "ADMIN") throw new AuthError("Forbidden", 403);
  return session;
}

export async function getCurrentUser() {
  const session = await getSession();
  if (!session) return null;
  return prisma.user.findUnique({
    where: { id: session.id },
    include: {
      business: true,
      subscription: true,
    },
  });
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}
