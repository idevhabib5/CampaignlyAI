import { createHash } from "node:crypto";
import { z } from "zod";
import type { PrismaClient } from "@prisma/client";
import { handleApiError, jsonOk, jsonError } from "@/lib/api";
import { recipe, parsePhoto } from "@/lib/services/ads/photo";
import { renderPhoto } from "@/lib/services/ads/photo-render";
import { runBradleyFilter } from "@/lib/services/ads/bradley";
import {
  readStoredObject,
  makeStorageKey,
  putObject,
  deleteObject,
} from "@/lib/services/media/storage";
import { MAX_MEDIA_BYTES } from "@/lib/services/media/inspect";

const save = recipe.extend({
  requestId: z.string().uuid(),
  previous: z.string().max(100).nullable(),
});

export async function savePhotoDraft(
  prisma: PrismaClient,
  userId: string,
  req: Request,
) {
  try {
    const { requestId, previous, ...edit } = save.parse(await req.json());
    const id =
      "photo_" +
      createHash("sha256")
        .update(JSON.stringify([userId, requestId, previous, edit]))
        .digest("hex");
    const [business, source, existing, prior] = await Promise.all([
      prisma.businessProfile.findUnique({ where: { userId } }),
      prisma.mediaAsset.findFirst({
        where: {
          id: edit.photo,
          userId,
          mediaType: "image",
          processingStatus: "ready",
        },
      }),
      prisma.adCreative.findUnique({ where: { id } }),
      previous
        ? prisma.adCreative.findFirst({
            where: { id: previous, userId, status: "photo_draft" },
          })
        : null,
    ]);
    if (
      !business ||
      !source?.storageKey ||
      (source.businessId && source.businessId !== business.id)
    )
      return jsonError("Choose an available photo from this business.", 404);
    if (existing?.userId === userId) return jsonOk({ id });
    const old = parsePhoto(prior?.generationMetaJson ?? null);
    if (previous && (!old || old.businessId !== business.id))
      return jsonError(
        "A newer version exists. Save a copy to keep your changes.",
        409,
      );
    const check = runBradleyFilter({ ...edit, industry: business.industry });
    const bytes = await readStoredObject(
      source.storageKey,
      MAX_MEDIA_BYTES,
      req.signal,
    );
    const body = await renderPhoto(bytes, edit);
    const file = await putObject({
      key: makeStorageKey(userId, "feed.jpg"),
      body,
      contentType: "image/jpeg",
      signal: req.signal,
    });
    try {
      await prisma.$transaction(async (tx) => {
        if (
          !(await tx.mediaAsset.findFirst({
            where: { id: source.id, userId, processingStatus: "ready" },
          }))
        )
          throw Error("Photo unavailable. Choose another photo.");
        if (previous) {
          const result = await tx.adCreative.updateMany({
            where: { id: previous, userId, status: "photo_draft" },
            data: { status: "photo_previous" },
          });
          if (!result.count)
            throw Error("This draft changed. Save a copy to keep your work.");
        }
        const media = await tx.mediaAsset.create({
          data: {
            userId,
            businessId: business.id,
            parentId: source.id,
            source: "photo_draft",
            filename: "feed.jpg",
            url: file.url,
            storageKey: file.storageKey,
            mimeType: "image/jpeg",
            mediaType: "image",
            width: 1080,
            height: 1080,
            sizeBytes: body.length,
            placement: "feed_square",
            brandApplied: !!edit.accent,
            inspectedAt: new Date(),
          },
        });
        const meta = {
          ...edit,
          name: business.businessName,
          businessId: business.id,
          mediaId: media.id,
          revision: (old?.revision || 0) + 1,
        };
        await tx.adCreative.create({
          data: {
            id,
            userId,
            status: "photo_draft",
            templateId: "photo-v1",
            headline: edit.headline,
            primaryText: edit.primaryText,
            cta: edit.cta,
            complianceStatus: check.status,
            complianceScore: check.score,
            complianceNotes: check.notes.join(" "),
            generationMetaJson: JSON.stringify(meta),
          },
        });
      });
    } catch (error) {
      await deleteObject(file.storageKey).catch(() => undefined);
      if (await prisma.adCreative.findFirst({ where: { id, userId } }))
        return jsonOk({ id });
      throw error;
    }
    return jsonOk({ id });
  } catch (error) {
    return handleApiError(error);
  }
}
