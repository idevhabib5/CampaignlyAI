export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  SESSION_ABSOLUTE_SECONDS,
  SESSION_COOKIE_NAME,
  createSessionToken,
  hashPassword,
} from "@/lib/auth";
import {
  OAUTH_STATE_COOKIE,
  exchangeCodeForTokens,
  fetchGoogleProfile,
  getAppBaseUrl,
  isGoogleOAuthConfigured,
  randomPasswordSeed,
} from "@/lib/services/google-oauth";

function redirectWithError(message: string) {
  const base = getAppBaseUrl();
  return NextResponse.redirect(`${base}/login?error=${encodeURIComponent(message)}`);
}

/** Google OAuth callback — exchange code, upsert user, set session cookie. */
export async function GET(req: Request) {
  try {
    if (!isGoogleOAuthConfigured()) {
      return redirectWithError("Google sign-in is not configured");
    }

    const url = new URL(req.url);
    const error = url.searchParams.get("error");
    if (error) {
      return redirectWithError(url.searchParams.get("error_description") || error);
    }

    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    if (!code || !state) {
      return redirectWithError("Missing Google authorization code");
    }

    const cookieHeader = req.headers.get("cookie") || "";
    const stateCookie = cookieHeader
      .split(";")
      .map((p) => p.trim())
      .find((p) => p.startsWith(`${OAUTH_STATE_COOKIE}=`))
      ?.split("=")
      .slice(1)
      .join("=");

    if (!stateCookie || stateCookie !== state) {
      return redirectWithError("Invalid Google sign-in state. Please try again.");
    }

    const tokens = await exchangeCodeForTokens(code);
    const profile = await fetchGoogleProfile(tokens.access_token!);

    if (profile.email_verified === false) {
      return redirectWithError("Google email is not verified");
    }

    const email = profile.email.toLowerCase().trim();
    const name = (profile.name || email.split("@")[0] || "Google User").trim();

    let user = await prisma.user.findUnique({
      where: { email },
      include: { business: true },
    });

    if (!user) {
      user = await prisma.user.create({
        data: {
          email,
          name,
          passwordHash: await hashPassword(randomPasswordSeed()),
          role: "OWNER",
          subscription: {
            create: {
              plan: "TRIAL",
              status: "TRIALING",
              trialEndsAt: new Date(Date.now() + 14 * 86400000),
            },
          },
          business: {
            create: {
              businessName: `${name}'s Business`,
              industry: "Local Services",
              onboardingStep: 1,
              onboardingComplete: false,
            },
          },
        },
        include: { business: true },
      });
    } else if (profile.name && user.name !== profile.name) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: { name: profile.name },
        include: { business: true },
      });
    }

    const token = await createSessionToken({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });

    const redirectTo =
      user.role === "ADMIN"
        ? "/admin"
        : user.business?.onboardingComplete
          ? "/dashboard"
          : "/onboarding";

    const res = NextResponse.redirect(`${getAppBaseUrl()}${redirectTo}`);
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_ABSOLUTE_SECONDS,
    });
    res.cookies.set(OAUTH_STATE_COOKIE, "", {
      httpOnly: true,
      path: "/",
      maxAge: 0,
    });
    return res;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Google sign-in failed";
    return redirectWithError(message);
  }
}
