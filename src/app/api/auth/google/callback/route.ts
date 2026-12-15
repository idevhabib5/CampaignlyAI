export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  hashPassword,
  sessionCookieOptions,
} from "@/lib/auth";
import {
  OAUTH_REDIRECT_COOKIE,
  OAUTH_STATE_COOKIE,
  exchangeCodeForTokens,
  fetchGoogleProfile,
  getAppBaseUrl,
  isGoogleOAuthConfigured,
  oauthStateMatches,
  randomPasswordSeed,
  resolveRequestOrigin,
} from "@/lib/services/google-oauth";

function redirectWithError(base: string, message: string) {
  return NextResponse.redirect(`${base}/login?error=${encodeURIComponent(message)}`);
}

function clearOAuthCookies(res: NextResponse) {
  const clear = sessionCookieOptions({ maxAge: 0 });
  res.cookies.set(OAUTH_STATE_COOKIE, "", clear);
  res.cookies.set(OAUTH_REDIRECT_COOKIE, "", clear);
}

/** Google OAuth callback — exchange code, upsert user, set session cookie. */
export async function GET(req: Request) {
  const requestOrigin = resolveRequestOrigin(req);
  const configured = getAppBaseUrl();
  // Stay on the callback host so the session cookie is sent on the next page.
  const base = requestOrigin || configured;

  try {
    if (!isGoogleOAuthConfigured()) {
      return redirectWithError(base, "Google sign-in is not configured");
    }

    const url = new URL(req.url);
    const error = url.searchParams.get("error");
    if (error) {
      return redirectWithError(base, url.searchParams.get("error_description") || error);
    }

    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    if (!code || !state) {
      return redirectWithError(base, "Missing Google authorization code");
    }

    const cookieStore = await cookies();
    const stateCookie = cookieStore.get(OAUTH_STATE_COOKIE)?.value;
    const redirectCookie = cookieStore.get(OAUTH_REDIRECT_COOKIE)?.value;

    if (!oauthStateMatches(stateCookie, state)) {
      const res = redirectWithError(base, "Invalid Google sign-in state. Please try again.");
      clearOAuthCookies(res);
      return res;
    }

    const redirectUri =
      redirectCookie || `${base}/api/auth/google/callback`;

    const tokens = await exchangeCodeForTokens(code, redirectUri);
    const profile = await fetchGoogleProfile(tokens.access_token!);

    if (profile.email_verified === false) {
      return redirectWithError(base, "Google email is not verified");
    }

    const email = profile.email.toLowerCase().trim();
    const name = (profile.name || email.split("@")[0] || "Google User").trim();

    let user = await prisma.user.findUnique({
      where: { email },
      include: { business: true },
    });

    if (!user) {
      user = await prisma.$transaction(async (tx) =>
        tx.user.create({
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
        }),
      );
    } else {
      if (!user.business) {
        await prisma.businessProfile.create({
          data: {
            userId: user.id,
            businessName: `${name}'s Business`,
            industry: "Local Services",
            onboardingStep: 1,
            onboardingComplete: false,
          },
        });
      }
      if (profile.name && user.name !== profile.name) {
        user = await prisma.user.update({
          where: { id: user.id },
          data: { name: profile.name },
          include: { business: true },
        });
      } else if (!user.business) {
        user = await prisma.user.findUniqueOrThrow({
          where: { id: user.id },
          include: { business: true },
        });
      }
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

    // Relative redirect keeps the browser on the same host that received Set-Cookie.
    const res = NextResponse.redirect(new URL(redirectTo, `${base}/`));
    res.cookies.set(SESSION_COOKIE_NAME, token, sessionCookieOptions());
    clearOAuthCookies(res);
    return res;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Google sign-in failed";
    const res = redirectWithError(base, message);
    clearOAuthCookies(res);
    return res;
  }
}
