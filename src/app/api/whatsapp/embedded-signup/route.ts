export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";
import {
  completeEmbeddedSignup,
  getConnectionSnapshot,
  isEmbeddedSignupEnabled,
} from "@/lib/services/whatsapp";

const bodySchema = z.object({
  code: z.string().trim().min(8).max(2000),
  wabaId: z.string().trim().min(3).max(64),
  phoneNumberId: z.string().trim().min(3).max(64),
  onboardingMode: z.enum(["cloud_api", "coexistence"]),
  sessionEvent: z.enum([
    "FINISH",
    "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING",
    "FINISH_ONLY_WABA",
  ]),
  isOnBusinessApp: z.boolean(),
});

export async function POST(req: Request) {
  try {
    const session = await requireSession();
    if (!isEmbeddedSignupEnabled()) {
      return jsonError("WhatsApp Embedded Signup is not configured.", 503);
    }
    const data = bodySchema.parse(await req.json());
    await completeEmbeddedSignup({
      userId: session.id,
      code: data.code,
      wabaId: data.wabaId,
      phoneNumberId: data.phoneNumberId,
      onboardingMode: data.onboardingMode,
      sessionEvent: data.sessionEvent,
      isOnBusinessApp: data.isOnBusinessApp,
    });
    const connection = await getConnectionSnapshot(session.id);
    return jsonOk({
      connection,
      message: "WhatsApp connected.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
