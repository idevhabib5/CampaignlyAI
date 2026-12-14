/**
 * Resend email helper (FE-04 password reset).
 * Secrets via env only — never hardcode.
 */

/** True when API key + FROM are set. Does not guarantee a verified production domain. */
export function isResendConfigured() {
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim());
}

/** Resend's sandbox sender can only deliver to the account owner's email. */
export function isResendTestSender(from = process.env.EMAIL_FROM?.trim() || "") {
  return /@resend\.dev\b/i.test(from) || /onboarding@resend\.dev/i.test(from);
}

/**
 * Dev-only: expose reset link in API when ALLOW_DEV_RESET_LINK=true
 * (or NODE_ENV=development with that flag). Never on production Vercel.
 */
export function allowDevResetLinkFallback() {
  if (process.env.ALLOW_DEV_RESET_LINK === "true" && process.env.NODE_ENV === "development") {
    return true;
  }
  return false;
}

export type SendEmailResult =
  | { ok: true }
  | {
      ok: false;
      error: string;
      code?: "not_configured" | "test_sender" | "test_recipient_only" | "api_error";
    };

export async function sendPasswordResetEmail(input: {
  to: string;
  resetLink: string;
}): Promise<SendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!apiKey || !from) {
    return {
      ok: false,
      code: "not_configured",
      error: "Resend is not configured (RESEND_API_KEY / EMAIL_FROM)",
    };
  }

  if (isResendTestSender(from) && process.env.NODE_ENV === "production") {
    return {
      ok: false,
      code: "test_sender",
      error:
        "EMAIL_FROM uses Resend test sender (resend.dev). Verify a domain and set EMAIL_FROM to that domain.",
    };
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [input.to],
      subject: "Reset your Campaignly.AI password",
      html: `
        <div style="font-family:system-ui,sans-serif;max-width:480px;margin:0 auto;color:#0c1a1a">
          <p style="font-size:18px;font-weight:600">Reset your password</p>
          <p>We received a request to reset your Campaignly.AI password.</p>
          <p style="margin:24px 0">
            <a href="${input.resetLink}"
               style="display:inline-block;background:#0f766e;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">
              Reset password
            </a>
          </p>
          <p style="font-size:14px;color:#5b6b6b">This link expires in 1 hour and can be used once. If you did not request this, you can ignore this email.</p>
          <p style="font-size:12px;color:#94a3b8;word-break:break-all">${input.resetLink}</p>
        </div>
      `,
      text: `Reset your Campaignly.AI password:\n${input.resetLink}\n\nThis link expires in 1 hour. If you did not request this, ignore this email.`,
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    const testOnly =
      res.status === 403 &&
      /only send testing emails to your own email address/i.test(body);
    return {
      ok: false,
      code: testOnly ? "test_recipient_only" : "api_error",
      error: `Resend API error (${res.status}): ${body.slice(0, 300)}`,
    };
  }

  return { ok: true };
}
