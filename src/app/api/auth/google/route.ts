export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { NextResponse } from "next/server";
import {
  OAUTH_STATE_COOKIE,
  buildGoogleAuthorizeUrl,
  createOAuthState,
  isGoogleOAuthConfigured,
} from "@/lib/services/google-oauth";

/** Start Google OAuth — redirects the browser to Google. */
export async function GET() {
  if (!isGoogleOAuthConfigured()) {
    return NextResponse.redirect(
      new URL(
        "/login?error=" + encodeURIComponent("Google sign-in is not configured"),
        process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
      )
    );
  }

  const state = createOAuthState();
  const url = buildGoogleAuthorizeUrl(state);
  const res = NextResponse.redirect(url);
  res.cookies.set(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 10 * 60,
  });
  return res;
}
