export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { requireSession } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/api";
import { getAiRuntimeConfig, probeAiProviders } from "@/lib/services/ai";

export async function GET(req: Request) {
  try {
    await requireSession();
    const url = new URL(req.url);
    const probe = url.searchParams.get("probe") === "1";

    if (probe) {
      const providers = await probeAiProviders();
      return jsonOk({ config: getAiRuntimeConfig(), providers });
    }

    return jsonOk({ config: getAiRuntimeConfig() });
  } catch (error) {
    return handleApiError(error);
  }
}
