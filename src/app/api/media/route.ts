import { ingestMedia } from "@/lib/services/media/library";
import { inspectMedia, MAX_MEDIA_BYTES } from "@/lib/services/media/inspect";
import { readObjectBuffer, putObject, makeStorageKey } from "@/lib/services/media/storage";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { withBusinessState } from "@/lib/services/onboarding/business-state";
import { handleApiError, jsonOk } from "@/lib/api";
import {
  getPlacementSizes,
  getMediaPipelineMeta,
  processResize,
  processBrand,
  processEnhance,
  processSnippet,
  processCaptions,
  processManualEdit,
  processSaveCaptions,
  deleteObject,
  repairLocalAssetUrl,
} from "@/lib/services/media";

export async function GET(req: Request) {
  try {
    const session = await requireSession();
    const url = new URL(req.url);
    const parentId = url.searchParams.get("parentId");
    const assets = await prisma.mediaAsset.findMany({
      where: {
        userId: session.id,
        ...(parentId ? { parentId } : {}),
      },
      orderBy: { createdAt: "desc" },
      include: { renderedBy: { select: { projectId: true, projectRevision: true, status: true } } },
    });

    // Repair broken local preview URLs (absolute localhost + JPEG saved as .png)
    const repaired = await Promise.all(
      assets.map(async (asset) => {
        const fix = await repairLocalAssetUrl(asset);
        if (fix.changed) {
          return prisma.mediaAsset.update({
            where: { id: asset.id },
            data: {
              url: fix.url,
              storageKey: fix.storageKey,
              mimeType: fix.mimeType,
            },
            include: { renderedBy: { select: { projectId: true, projectRevision: true, status: true } } },
          });
        }
        return asset;
      })
    );

    const pipeline = await getMediaPipelineMeta();
    return jsonOk({ assets: repaired, placements: getPlacementSizes(), pipeline });
  } catch (error) {
    return handleApiError(error);
  }
}

const actionSchema = z.object({
  action: z.enum([
    "inspect",
    "caption",
    "save_captions",
    "resize",
    "brand",
    "enhance",
    "snippet",
    "manual_edit",
    "delete",
  ]),
  assetId: z.string().min(1),
  placementId: z.string().optional(),
  durationSec: z.number().optional(),
  captionText: z.string().optional(),
  crop: z
    .object({
      x: z.number(),
      y: z.number(),
      w: z.number(),
      h: z.number(),
    })
    .optional(),
  trim: z
    .object({
      startSec: z.number(),
      endSec: z.number(),
    })
    .optional(),
});

async function getBrandKit(userId: string) {
  const profile = await prisma.businessProfile.findUnique({ where: { userId } });
  return {
    brandColors: profile?.brandColors || "#0f766e,#ea580c",
    logoUrl: profile?.logoUrl || null,
    industry: profile?.industry || null,
    businessName: profile?.businessName || null,
  };
}

async function createChildAsset(
  userId: string,
  parentId: string,
  data: {
    filename: string;
    mimeType: string;
    mediaType: string;
    url: string;
    storageKey?: string;
    width?: number;
    height?: number;
    durationSec?: number;
    brandApplied?: boolean;
    captions?: string;
    captionTrackUrl?: string;
    placement?: string;
    source: string;
    notes?: string;
  }
) {
  let preview: Awaited<ReturnType<typeof putObject>> | undefined;
  try {
    const parent = await prisma.mediaAsset.findFirstOrThrow({ where: { id: parentId, userId } });
    const { thumbnail, ext, contentHash, ...measured } = await inspectMedia(await readObjectBuffer(data.storageKey, data.url));
    void ext; void contentHash;
    preview = thumbnail ? await putObject({ key: makeStorageKey(userId, "thumbnail.jpg"), body: thumbnail, contentType: "image/jpeg" }) : undefined;
    return await prisma.mediaAsset.create({
      data: {
        userId,
        parentId,
        businessId: parent.businessId,
        sourceUrl: parent.sourceUrl,
        sourcePageUrl: parent.sourcePageUrl,
        filename: data.filename,
        url: data.url,
        storageKey: data.storageKey,
        brandApplied: data.brandApplied ?? false,
        captions: data.captions,
        captionTrackUrl: data.captionTrackUrl,
        placement: data.placement,
        source: data.source,
        processingStatus: "ready",
        notes: data.notes,
        ...measured,
        thumbnailUrl: preview?.url,
        thumbnailStorageKey: preview?.storageKey,
      },
    });
  } catch (error) {
    await Promise.allSettled([deleteObject(data.storageKey), deleteObject(preview?.storageKey)]);
    throw error;
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireSession();
    const contentType = req.headers.get("content-type") || "";

    // FE-1: multipart upload
    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File)) {
        throw new Error("Missing file field");
      }
      if (file.size > MAX_MEDIA_BYTES) throw Error("File too large (max 25MB).");
      const result = await ingestMedia(prisma, {
        userId: session.id, filename: file.name || "upload.bin",
        mimeType: file.type, buffer: Buffer.from(await file.arrayBuffer()),
      });
      return jsonOk({ ...result, pipeline: await getMediaPipelineMeta() });
    }

    // JSON actions
    const body = actionSchema.parse(await req.json());
    const asset = await prisma.mediaAsset.findFirst({
      where: { id: body.assetId, userId: session.id },
    });
    if (!asset) throw new Error("Asset not found");

    if (body.action === "delete") {
      await withBusinessState(prisma, session.id, async tx => {
        if (asset.source === "photo_draft" || await tx.mediaAsset.count({where:{parentId:asset.id,source:"photo_draft"}})) throw Error("This image is used by a saved ad.");
        if (await tx.campaign.count({ where: { mediaAssetId: asset.id } })) throw Error("This file is attached to a campaign and cannot be deleted.");
        if (await tx.videoProjectAsset.count({ where: { assetId: asset.id } })) throw Error("This file is used by a storyboard. Delete that storyboard before removing its source media.");
        await tx.mediaAsset.delete({ where: { id: asset.id } });
      });
      await Promise.allSettled([deleteObject(asset.storageKey), deleteObject(asset.thumbnailStorageKey)]);
      return jsonOk({ deleted: true, id: asset.id });
    }

    if (body.action === "inspect") {
      if (!asset.storageKey) throw Error("Only stored files can be inspected. Upload the original file first.");
      const { thumbnail, ext, ...metadata } = await inspectMedia(await readObjectBuffer(asset.storageKey, asset.url));
      void ext;
      // Existing variants keep independent identities; dedup applies to ingested originals.
      const { contentHash, ...measured } = metadata;
      void contentHash;
      const preview = thumbnail ? await putObject({ key: makeStorageKey(session.id, "thumbnail.jpg"), body: thumbnail, contentType: "image/jpeg" }) : undefined;
      try {
        const updated = await prisma.mediaAsset.update({ where: { id: asset.id }, data: { ...measured, thumbnailUrl: preview?.url, thumbnailStorageKey: preview?.storageKey } });
        await deleteObject(asset.thumbnailStorageKey);
        return jsonOk({ asset: updated });
      } catch (error) {
        await deleteObject(preview?.storageKey);
        throw error;
      }
    }

    const brand = await getBrandKit(session.id);
    const ref = {
      id: asset.id,
      userId: asset.userId,
      filename: asset.filename,
      mimeType: asset.mimeType,
      mediaType: asset.mediaType,
      url: asset.url,
      storageKey: asset.storageKey,
      width: asset.width,
      height: asset.height,
      durationSec: asset.durationSec,
    };

    await prisma.mediaAsset.update({
      where: { id: asset.id },
      data: { processingStatus: "processing" },
    });

    try {
      if (body.action === "caption") {
        const result = await processCaptions({
          asset: ref,
          industry: brand.industry,
          businessName: brand.businessName,
        });
        const updated = await prisma.mediaAsset.update({
          where: { id: asset.id },
          data: {
            captions: result.captions,
            captionTrackUrl: result.captionTrackUrl,
            processingStatus: "ready",
            notes: result.notes,
          },
        });
        return jsonOk({ asset: updated, provider: result.provider });
      }

      if (body.action === "save_captions") {
        const text = body.captionText?.trim();
        if (!text) throw new Error("Enter caption text before saving.");
        const result = await processSaveCaptions({ asset: ref, text });
        const updated = await prisma.mediaAsset.update({
          where: { id: asset.id },
          data: {
            captions: result.captions,
            captionTrackUrl: result.captionTrackUrl,
            processingStatus: "ready",
            notes: result.notes,
          },
        });
        return jsonOk({ asset: updated });
      }

      if (body.action === "resize") {
        if (!body.placementId) throw new Error("placementId required");
        const out = await processResize({ asset: ref, placementId: body.placementId });
        const child = await createChildAsset(session.id, asset.id, {
          filename: out.filename,
          mimeType: out.mimeType,
          mediaType: out.mediaType,
          url: out.url,
          storageKey: out.storageKey,
          width: out.width,
          height: out.height,
          durationSec: "durationSec" in out ? out.durationSec : undefined,
          brandApplied: out.brandApplied,
          placement: out.placement,
          source: out.source,
          notes: out.notes,
        });
        await prisma.mediaAsset.update({
          where: { id: asset.id },
          data: { processingStatus: "ready" },
        });
        return jsonOk({ asset: child });
      }

      if (body.action === "brand") {
        const out = await processBrand({
          asset: ref,
          brand: { brandColors: brand.brandColors, logoUrl: brand.logoUrl },
        });
        const child = await createChildAsset(session.id, asset.id, {
          filename: out.filename,
          mimeType: out.mimeType,
          mediaType: out.mediaType,
          url: out.url,
          storageKey: out.storageKey,
          width: out.width,
          height: out.height,
          durationSec: "durationSec" in out ? out.durationSec : undefined,
          brandApplied: true,
          source: out.source,
          notes: out.notes,
        });
        await prisma.mediaAsset.update({
          where: { id: asset.id },
          data: { processingStatus: "ready" },
        });
        return jsonOk({ asset: child });
      }

      if (body.action === "enhance") {
        const out = await processEnhance({ asset: ref });
        const child = await createChildAsset(session.id, asset.id, {
          filename: out.filename,
          mimeType: out.mimeType,
          mediaType: out.mediaType,
          url: out.url,
          storageKey: out.storageKey,
          width: out.width,
          height: out.height,
          brandApplied: false,
          source: out.source,
          notes: out.notes,
        });
        await prisma.mediaAsset.update({
          where: { id: asset.id },
          data: { processingStatus: "ready" },
        });
        return jsonOk({ asset: child });
      }

      if (body.action === "snippet") {
        const out = await processSnippet({ asset: ref, durationSec: body.durationSec });
        const child = await createChildAsset(session.id, asset.id, {
          filename: out.filename,
          mimeType: out.mimeType,
          mediaType: out.mediaType,
          url: out.url,
          storageKey: out.storageKey,
          width: out.width,
          height: out.height,
          durationSec: out.durationSec,
          brandApplied: false,
          source: out.source,
          notes: out.notes,
        });
        await prisma.mediaAsset.update({
          where: { id: asset.id },
          data: { processingStatus: "ready" },
        });
        return jsonOk({ asset: child });
      }

      if (body.action === "manual_edit") {
        const out = await processManualEdit({
          asset: ref,
          crop: body.crop,
          trim: body.trim,
        });
        const child = await createChildAsset(session.id, asset.id, {
          filename: out.filename,
          mimeType: out.mimeType,
          mediaType: out.mediaType,
          url: out.url,
          storageKey: out.storageKey,
          width: out.width,
          height: out.height,
          durationSec: "durationSec" in out ? out.durationSec : undefined,
          brandApplied: false,
          source: out.source,
          notes: out.notes,
        });
        await prisma.mediaAsset.update({
          where: { id: asset.id },
          data: { processingStatus: "ready" },
        });
        return jsonOk({ asset: child });
      }

      throw new Error("Unknown action");
    } catch (err) {
      await prisma.mediaAsset.update({
        where: { id: asset.id },
        data: { processingStatus: asset.processingStatus },
      });
      throw err;
    }
  } catch (error) {
    return handleApiError(error);
  }
}
