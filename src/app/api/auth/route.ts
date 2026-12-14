export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { randomBytes } from "crypto";
import { z } from "zod";
import { prisma } from "@/lib/db";
import {
  MIN_PASSWORD_LENGTH,
  assertPasswordPolicy,
  createSessionToken,
  hashPassword,
  requireSession,
  setSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";
import {
  allowDevResetLinkFallback,
  isResendConfigured,
  sendPasswordResetEmail,
} from "@/lib/services/email/resend";


const registerSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(MIN_PASSWORD_LENGTH),
  businessName: z.string().min(2).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const resetRequestSchema = z.object({
  email: z.string().email(),
});

const resetPasswordSchema = z.object({
  token: z.string().min(10),
  password: z.string().min(MIN_PASSWORD_LENGTH),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const action = body.action as string;

    if (action === "register") {
      const data = registerSchema.parse(body);
      assertPasswordPolicy(data.password);
      const existing = await prisma.user.findUnique({ where: { email: data.email.toLowerCase() } });
      if (existing) return jsonError("Email already registered", 409);

      const user = await prisma.user.create({
        data: {
          name: data.name,
          email: data.email.toLowerCase(),
          passwordHash: await hashPassword(data.password),
          role: "OWNER",
          subscription: {
            create: {
              plan: "TRIAL",
              status: "TRIALING",
              trialEndsAt: new Date(Date.now() + 14 * 86400000),
            },
          },
          ...(data.businessName
            ? {
                business: {
                  create: {
                    businessName: data.businessName,
                    industry: "Local Services",
                    onboardingStep: 1,
                    onboardingComplete: false,
                  },
                },
              }
            : {}),
        },
      });

      const token = await createSessionToken({
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      });
      await setSessionCookie(token);

      return jsonOk({
        user: { id: user.id, email: user.email, name: user.name, role: user.role },
        redirectTo: "/onboarding",
      });
    }

    if (action === "login") {
      const data = loginSchema.parse(body);
      const user = await prisma.user.findUnique({
        where: { email: data.email.toLowerCase() },
        include: { business: true },
      });
      if (!user || !(await verifyPassword(data.password, user.passwordHash))) {
        return jsonError("Invalid email or password", 401);
      }

      const token = await createSessionToken({
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      });
      await setSessionCookie(token);

      const redirectTo =
        user.role === "ADMIN"
          ? "/admin"
          : user.business?.onboardingComplete
            ? "/dashboard"
            : "/onboarding";

      return jsonOk({
        user: { id: user.id, email: user.email, name: user.name, role: user.role },
        redirectTo,
      });
    }

    if (action === "google") {
      // Real Google OAuth starts at GET /api/auth/google (browser redirect).
      return jsonError(
        "Use Continue with Google — it redirects to /api/auth/google",
        400
      );
    }

    if (action === "request_password_reset") {
      const data = resetRequestSchema.parse(body);
      const email = data.email.toLowerCase().trim();
      // Same response whether or not the account exists (no email enumeration).
      const successMessage =
        "If an account exists for that email, we sent a one-time reset link. It expires in 1 hour.";

      const user = await prisma.user.findUnique({ where: { email } });
      if (!user) {
        return jsonOk({ message: successMessage });
      }

      const token = randomBytes(32).toString("hex");
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

      await prisma.passwordResetToken.updateMany({
        where: { email, used: false },
        data: { used: true },
      });
      await prisma.passwordResetToken.create({
        data: { email, token, expiresAt },
      });

      const base = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
      const resetLink = `${base}/reset-password?token=${token}`;
      const showDevLink = allowDevResetLinkFallback();

      if (!isResendConfigured()) {
        console.error("[password-reset] RESEND_API_KEY / EMAIL_FROM not configured");
        if (showDevLink) {
          return jsonOk({
            message: `${successMessage} (dev: email not configured — link below.)`,
            resetLink,
          });
        }
        return jsonError("Password reset email is temporarily unavailable. Try again later.", 503);
      }

      const sent = await sendPasswordResetEmail({ to: email, resetLink });
      if (!sent.ok) {
        console.error("[password-reset]", sent.code, sent.error);
        if (showDevLink) {
          return jsonOk({
            message: `${successMessage} (dev: send failed — link below.)`,
            resetLink,
          });
        }
        return jsonError("Could not send reset email. Try again shortly.", 502);
      }

      return jsonOk({ message: successMessage });
    }

    if (action === "update_profile") {
      const session = await requireSession();
      const data = z
        .object({
          name: z.string().min(2).max(120),
          currentPassword: z.string().min(1),
        })
        .parse(body);
      const user = await prisma.user.findUnique({ where: { id: session.id } });
      if (!user) return jsonError("Unauthorized", 401);
      if (!(await verifyPassword(data.currentPassword, user.passwordHash))) {
        return jsonError("Current password is incorrect", 401);
      }
      const updated = await prisma.user.update({
        where: { id: user.id },
        data: { name: data.name.trim() },
      });
      const token = await createSessionToken({
        id: updated.id,
        email: updated.email,
        name: updated.name,
        role: updated.role,
      });
      await setSessionCookie(token);
      return jsonOk({
        user: { id: updated.id, email: updated.email, name: updated.name, role: updated.role },
      });
    }

    if (action === "change_password") {
      const session = await requireSession();
      const data = z
        .object({
          currentPassword: z.string().min(1),
          newPassword: z.string().min(MIN_PASSWORD_LENGTH),
        })
        .parse(body);
      assertPasswordPolicy(data.newPassword);
      const user = await prisma.user.findUnique({ where: { id: session.id } });
      if (!user) return jsonError("Unauthorized", 401);
      if (!(await verifyPassword(data.currentPassword, user.passwordHash))) {
        return jsonError("Current password is incorrect", 401);
      }
      await prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: await hashPassword(data.newPassword) },
      });
      return jsonOk({ message: "Password updated." });
    }

    if (action === "reset_password") {
      const data = resetPasswordSchema.parse(body);
      assertPasswordPolicy(data.password);
      const record = await prisma.passwordResetToken.findUnique({ where: { token: data.token } });
      if (!record || record.used || record.expiresAt < new Date()) {
        return jsonError("Invalid or expired reset token", 400);
      }

      const user = await prisma.user.findUnique({ where: { email: record.email } });
      if (!user) return jsonError("User not found", 404);

      await prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: await hashPassword(data.password) },
      });
      await prisma.passwordResetToken.update({
        where: { id: record.id },
        data: { used: true },
      });
      // Invalidate any other outstanding tokens for this email
      await prisma.passwordResetToken.updateMany({
        where: { email: record.email, used: false },
        data: { used: true },
      });

      return jsonOk({ message: "Password updated. You can sign in now." });
    }

    return jsonError("Unknown action");
  } catch (error) {
    return handleApiError(error);
  }
}
