export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { NextResponse } from "next/server";
import {
  OAUTH_REDIRECT_COOKIE,
  OAUTH_STATE_COOKIE,
  buildGoogleAuthorizeUrl,
  createOAuthState,
  getAppBaseUrl,
  isGoogleOAuthConfigured,
  isHttpsRequest,
  resolveGoogleRedirectUri,
  resolveRequestOrigin,
} from "@/lib/services/google-oauth";

const OAUTH_COOKIE_MAX_AGE = 10 * 60;

/** Start Google OAuth — redirects the browser to Google. */
export async function GET(req: Request) {
  const origin = resolveRequestOrigin(req);
  const fallbackBase = getAppBaseUrl();

  if (!isGoogleOAuthConfigured()) {
    return NextResponse.redirect(
      new URL(
        "/login?error=" + encodeURIComponent("Google sign-in is not configured"),
        origin || fallbackBase
      )
    );
  }

  const state = createOAuthState();
  const redirectUri = resolveGoogleRedirectUri(req);
  const url = buildGoogleAuthorizeUrl(state, redirectUri);
  const secure = isHttpsRequest(req);

  const res = NextResponse.redirect(url);
  const cookieBase = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure,
    path: "/",
    maxAge: OAUTH_COOKIE_MAX_AGE,
  };
  res.cookies.set(OAUTH_STATE_COOKIE, state, cookieBase);
  res.cookies.set(OAUTH_REDIRECT_COOKIE, redirectUri, cookieBase);
  return res;
}
