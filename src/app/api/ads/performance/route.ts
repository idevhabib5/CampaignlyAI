export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";
import {
  runInsightsFeedbackJob,
  syncInsightsForCampaign,
} from "@/lib/services/ads/insights";

const schema = z.object({
  action: z.enum(["sync", "feedback_job"]),
  campaignId: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const session = await requireSession();
    const body = schema.parse(await req.json());

    if (body.action === "feedback_job") {
      const result = await runInsightsFeedbackJob(session.id);
      return jsonOk(result);
    }

    if (!body.campaignId) {
      return jsonError("campaignId required", 400);
    }

    const result = await syncInsightsForCampaign(session.id, body.campaignId);
    return jsonOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
