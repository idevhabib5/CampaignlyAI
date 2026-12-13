export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";
import {
  getIndustryTemplate,
  listIndustryTemplates,
  upsertUserTemplateCustomization,
} from "@/lib/services/ads/templates";

export async function GET(req: Request) {
  try {
    const session = await requireSession();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id") || searchParams.get("slug");
    if (id) {
      const template = await getIndustryTemplate(session.id, id);
      if (!template) return jsonError("Template not found", 404);
      return jsonOk({ template });
    }
    const templates = await listIndustryTemplates(session.id);
    return jsonOk({ templates });
  } catch (error) {
    return handleApiError(error);
  }
}

const updateSchema = z.object({
  slug: z.string().min(1),
  name: z.string().optional(),
  audiences: z.array(z.string()).optional(),
  problems: z.array(z.string()).optional(),
  desires: z.array(z.string()).optional(),
  angles: z.array(z.string()).optional(),
  hookCategories: z.array(z.string()).optional(),
  offerTypes: z.array(z.string()).optional(),
  ctas: z.array(z.string()).optional(),
  creativeFormats: z.array(z.string()).optional(),
  funnelStrategies: z.array(z.string()).optional(),
  complianceNotes: z.array(z.string()).optional(),
});

export async function PATCH(req: Request) {
  try {
    const session = await requireSession();
    const body = updateSchema.parse(await req.json());
    const template = await upsertUserTemplateCustomization(session.id, body.slug, body);
    return jsonOk({ template });
  } catch (error) {
    return handleApiError(error);
  }
}
