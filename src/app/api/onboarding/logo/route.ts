import { withBusinessState } from "@/lib/services/onboarding/business-state";
import { assertWebsiteImport } from "@/lib/services/onboarding/business-policy";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { findWebsiteLogo } from "@/lib/services/onboarding/website";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";
import { deleteObject, uploadMediaFile } from "@/lib/services/media";
import { extractBrandColors } from "@/lib/services/onboarding/brand-colors";

/** Multipart logo upload for M01 — stores media asset + suggests brand colors. */
export async function POST(req: Request) {
  try {
    const session = await requireSession();
    const contentType = req.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      const input = await req.json().catch(() => null);
      if (typeof input?.url !== "string" || input.url.length > 1500)
        return jsonError("Enter a public website or image address.");
      const { business } = await withBusinessState(prisma, session.id, async (_tx, state) => state);
      assertWebsiteImport(business, input.url);
      // The downloader independently restricts redirects to this same host.
      let image;
      try {
        image = await findWebsiteLogo(input.url);
        if (image.url.href.length > 1000) throw Error("Logo URL too long");

      } catch {
        return jsonError(
          "We couldn’t read a logo from this address. Try a direct PNG, JPEG or WebP link, or upload the logo.",
          422,
        );
      }
      await withBusinessState(prisma, session.id, async (_tx, state) => {
        assertWebsiteImport(state.business, input.url);
        assertWebsiteImport(state.business, image.url.href);
      });
      const brandColors = await extractBrandColors(image.buffer);
      return jsonOk({ logoUrl: image.url.href, brandColors });
    }
    if (!contentType.includes("multipart/form-data")) {
      return jsonError("Expected multipart/form-data", 400);
    }

    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return jsonError("Missing file field", 400);
    }

    const mime = (file.type || "").toLowerCase();
    if (!mime.startsWith("image/")) {
      return jsonError("Logo must be an image (JPEG, PNG, or WebP)", 400);
    }

    if (file.size > 8 * 1024 * 1024) return jsonError("Logo too large (max 8MB)", 400);
    const buffer = Buffer.from(await file.arrayBuffer());
    if (buffer.length > 8 * 1024 * 1024) {
      return jsonError("Logo too large (max 8MB)", 400);
    }

    const uploaded = await uploadMediaFile({
      userId: session.id,
      filename: file.name || "logo.png",
      mimeType: mime,
      buffer,
    });

    if (uploaded.mediaType !== "image") {
      await Promise.allSettled([deleteObject(uploaded.storageKey), deleteObject(uploaded.thumbnailStorageKey)]);
      return jsonError("Logo must be an image", 400);
    }

    const asset = await prisma.mediaAsset.create({
      data: {
        userId: session.id,
        ...uploaded,
        contentHash: null,
        source: "logo_upload",
        processingStatus: "ready",
        notes: "Business logo from onboarding",
      },
    });

    let brandColors = null;
    try {
      brandColors = await extractBrandColors(buffer);
    } catch {
      /* No colour suggestion for images without visible pixels. */
    }

    // Upsert logo only — do not race a full profile create against step saves
    if (form.get("draftOnly") !== "1")
      await withBusinessState(prisma, session.id, async (tx) => tx.businessProfile.upsert({
        where: { userId: session.id },
        create: {
          userId: session.id,
          businessName: "My Business",
          industry: "Local Services",
          logoUrl: uploaded.url,
          brandColors: JSON.stringify(brandColors),
          onboardingStep: 2,
          onboardingComplete: false,
        },
        update: {
          logoUrl: uploaded.url,
        },
      }));

    return jsonOk({
      logoUrl: uploaded.url,
      assetId: asset.id,
      brandColors,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
