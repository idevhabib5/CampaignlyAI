export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/api";
import { ingestResearchEmbedding, retrieveResearchContext } from "@/lib/services/ads/retrieve";

const ingestSchema = z.object({
  action: z.literal("ingest"),
  researchItemId: z.string().min(1),
});

const retrieveSchema = z.object({
  action: z.literal("retrieve"),
  query: z.string().min(1),
  industry: z.string().optional(),
  objective: z.string().optional(),
  location: z.string().optional(),
  topK: z.number().optional(),
});

export async function POST(req: Request) {
  try {
    const session = await requireSession();
    const body = await req.json();

    if (body.action === "ingest") {
      const parsed = ingestSchema.parse(body);
      const embedding = await ingestResearchEmbedding(parsed.researchItemId, session.id);
      return jsonOk({
        embedding: {
          id: embedding.id,
          researchItemId: embedding.researchItemId,
          dimensions: embedding.dimensions,
          industry: embedding.industry,
        },
      });
    }

    const parsed = retrieveSchema.parse(body);
    const results = await retrieveResearchContext({
      userId: session.id,
      query: parsed.query,
      industry: parsed.industry,
      objective: parsed.objective,
      location: parsed.location,
      topK: parsed.topK,
    });
    return jsonOk({ results });
  } catch (error) {
    return handleApiError(error);
  }
}
