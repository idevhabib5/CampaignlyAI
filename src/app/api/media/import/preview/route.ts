import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api";
import { importBusiness } from "@/lib/services/media/library";
import { downloadPublic, mediaUrl, readCandidate } from "@/lib/services/media/website-import";
import { inspectMedia } from "@/lib/services/media/inspect";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function GET(req: Request) {
  try {
    const session = await requireSession();
    const token = new URL(req.url).searchParams.get("token") || "";
    if (token.length > 8000) throw Error("Invalid preview.");
    const ticket = await readCandidate(token, session.id);
    await importBusiness(prisma, session.id, ticket);
    const resource = await downloadPublic(mediaUrl(ticket.url), "media", AbortSignal.timeout(15000));
    const metadata = await inspectMedia(resource.buffer, ticket.mediaType === "image");
    if (metadata.mediaType !== ticket.mediaType || metadata.width < 32 || metadata.height < 32) throw Error("No usable preview.");
    await importBusiness(prisma, session.id, ticket);
    return new Response(new Uint8Array(metadata.thumbnail || resource.buffer), { headers: {
      "Content-Type": metadata.thumbnail ? "image/jpeg" : metadata.mimeType,
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer", "Content-Security-Policy": "default-src 'none'",
    } });
  } catch (error) { return handleApiError(error); }
}
