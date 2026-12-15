/**
 * Google OAuth (OpenID Connect) helpers for real "Continue with Google".
 */
import { createHash, randomBytes, timingSafeEqual } from "crypto";

export const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
export const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
export const GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v3/userinfo";
export const OAUTH_STATE_COOKIE = "campaignly_google_oauth_state";
export const OAUTH_REDIRECT_COOKIE = "campaignly_google_oauth_redirect";

export type GoogleProfile = {
  sub: string;
  email: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
};

export function isGoogleOAuthConfigured() {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

export function getAppBaseUrl() {
  const raw = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").trim();
  return raw.replace(/\/$/, "");
}

/** Env-configured redirect (no request context). */
export function getConfiguredGoogleRedirectUri() {
  const override = process.env.GOOGLE_REDIRECT_URI?.trim();
  if (override) return override.replace(/\/$/, "");
  return `${getAppBaseUrl()}/api/auth/google/callback`;
}

/** @deprecated Prefer getGoogleRedirectUri(req) so cookie host matches callback. */
export function getGoogleRedirectUri(req?: Request) {
  if (req) return resolveGoogleRedirectUri(req);
  return getConfiguredGoogleRedirectUri();
}

export function resolveRequestOrigin(req: Request): string {
  const forwardedHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const forwardedProto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (forwardedHost) {
    // Vercel edge/node often omits proto on internal hops — default to https there.
    const proto =
      forwardedProto ||
      (process.env.VERCEL || process.env.NODE_ENV === "production" ? "https" : "http");
    return `${proto}://${forwardedHost}`.replace(/\/$/, "");
  }
  if (process.env.VERCEL) {
    try {
      const host = new URL(req.url).host;
      if (host && !host.startsWith("127.") && host !== "localhost") {
        return `https://${host}`;
      }
    } catch {
      /* fall through */
    }
  }
  return new URL(req.url).origin;
}

function hostOf(url: string): string {
  try {
    return new URL(url).host.toLowerCase();
  } catch {
    return "";
  }
}

/**
 * Prefer the request origin when it differs from the env redirect host so the
 * state cookie (set on the current host) is present on the Google callback.
 * When hosts match, keep the configured redirect URI.
 */
export function resolveGoogleRedirectUri(req: Request): string {
  const origin = resolveRequestOrigin(req);
  const fromRequest = `${origin}/api/auth/google/callback`;
  const configured = getConfiguredGoogleRedirectUri();
  if (hostOf(configured) && hostOf(configured) === hostOf(fromRequest)) {
    return configured;
  }
  return fromRequest;
}

export function createOAuthState() {
  return randomBytes(24).toString("hex");
}

export function oauthStateMatches(cookieValue: string | undefined | null, queryState: string | undefined | null) {
  if (!cookieValue || !queryState) return false;
  const a = Buffer.from(cookieValue, "utf8");
  const b = Buffer.from(queryState, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function isHttpsRequest(req: Request) {
  return resolveRequestOrigin(req).startsWith("https://");
}

export function buildGoogleAuthorizeUrl(state: string, redirectUri: string) {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  if (!clientId) throw new Error("GOOGLE_CLIENT_ID is not configured");

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    access_type: "online",
    include_granted_scopes: "true",
    prompt: "select_account",
    state,
  });
  return `${GOOGLE_AUTH_URL}?${params.toString()}`;
}

export async function exchangeCodeForTokens(code: string, redirectUri: string) {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new Error("Google OAuth credentials are not configured");
  }

  const body = new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    grant_type: "authorization_code",
  });

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const data = (await res.json()) as {
    access_token?: string;
    id_token?: string;
    error?: string;
    error_description?: string;
  };
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || "Failed to exchange Google auth code");
  }
  return data;
}

export async function fetchGoogleProfile(accessToken: string): Promise<GoogleProfile> {
  const res = await fetch(GOOGLE_USERINFO_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = (await res.json()) as GoogleProfile & { error?: string };
  if (!res.ok || !data.email) {
    throw new Error(data.error || "Failed to load Google profile");
  }
  return data;
}

/** Opaque placeholder password hash seed (Google users sign in via OAuth only). */
export function randomPasswordSeed() {
  return createHash("sha256").update(randomBytes(32)).digest("hex");
}
