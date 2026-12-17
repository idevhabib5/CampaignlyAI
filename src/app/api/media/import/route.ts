import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleApiError, jsonOk } from "@/lib/api";
import { importBusiness, ingestMedia } from "@/lib/services/media/library";
import { discoverMedia, downloadPublic, mediaUrl, readCandidate, signCandidate } from "@/lib/services/media/website-import";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("scan") }),
  z.object({ action: z.literal("import"), token: z.string().max(8000), rightsConfirmed: z.literal(true) }),
]);

export async function GET() {
  try {
    const session = await requireSession();
    const business = await importBusiness(prisma, session.id);
    return jsonOk({ website: business.website });
  } catch (error) { return handleApiError(error); }
}

export async function POST(req: Request) {
  try {
    const session = await requireSession();
    const data = input.parse(await req.json());
    if (data.action === "scan") {
      const business = await importBusiness(prisma, session.id);
      const scan = await discoverMedia(business.website!);
      await importBusiness(prisma, session.id, { userId: session.id, businessId: business.id, host: business.approvedWebsiteHost!, pageUrl: business.website!, url: business.website!, mediaType: "image" });
      const candidates = await Promise.all(scan.candidates.map(async candidate => ({ ...candidate,
        token: await signCandidate({ userId: session.id, businessId: business.id, host: business.approvedWebsiteHost!, url: candidate.url, pageUrl: candidate.pageUrl, mediaType: candidate.mediaType }),
      })));
      return jsonOk({ ...scan, candidates });
    }
    const ticket = await readCandidate(data.token, session.id);
    await importBusiness(prisma, session.id, ticket);
    const resource = await downloadPublic(mediaUrl(ticket.url), "media", AbortSignal.timeout(15000));
    const filename = decodeURIComponent(resource.url.pathname.split("/").pop() || "website-media").slice(0, 120);
    return jsonOk(await ingestMedia(prisma, { userId: session.id, buffer: resource.buffer, filename, mimeType: resource.mimeType, ticket, finalSourceUrl: resource.url.href }));
  } catch (error) { return handleApiError(error); }
}
