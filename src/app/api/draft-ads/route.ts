import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api";
import { savePhotoDraft } from "@/lib/services/ads/photo-save";

export async function POST(req: Request) {
  try {
    const session = await requireSession();
    return await savePhotoDraft(prisma, session.id, req);
  } catch (error) {
    return handleApiError(error);
  }
}
