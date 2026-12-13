/**
 * Resend email helper (FE-04 password reset).
 * Secrets via env only — never hardcode.
 */

export function isResendConfigured() {
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim());
}

export type SendEmailResult =
  | { ok: true }
  | { ok: false; error: string; code?: "not_configured" | "test_recipient_only" | "api_error" };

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
        <p>We received a request to reset your Campaignly.AI password.</p>
        <p><a href="${input.resetLink}">Reset password</a></p>
        <p>This link expires in 1 hour. If you did not request this, you can ignore this email.</p>
        <p style="color:#64748b;font-size:12px;">Or paste: ${input.resetLink}</p>
      `,
      text: `Reset your Campaignly.AI password: ${input.resetLink}\n\nThis link expires in 1 hour.`,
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
