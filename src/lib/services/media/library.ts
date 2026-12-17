import type { PrismaClient } from "@prisma/client";
import { withBusinessState } from "../onboarding/business-state";
import { assertWebsiteImport, BusinessPolicyError } from "../onboarding/business-policy";
import { hashMedia } from "./inspect";
import { uploadMediaFile } from "./index";
import { deleteObject } from "./storage";
import type { ImportTicket } from "./website-import";

export async function importBusiness(db: PrismaClient, userId: string, ticket?: ImportTicket) {
  return withBusinessState(db, userId, async (_tx, { business }) => {
    if (!business?.identityLockedAt || !business.approvedWebsiteHost || !business.website)
      throw new BusinessPolicyError("Confirm a business with an approved website before importing media.");
    if (ticket && (ticket.businessId !== business.id || ticket.host !== business.approvedWebsiteHost))
      throw new BusinessPolicyError("This selection no longer belongs to the confirmed business.");
    assertWebsiteImport(business, ticket?.pageUrl || business.website);
    return business;
  });
}

export async function ingestMedia(db: PrismaClient, input: {
  userId: string; buffer: Buffer; filename: string; mimeType: string;
  ticket?: ImportTicket; finalSourceUrl?: string;
}) {
  if (input.ticket) await importBusiness(db, input.userId, input.ticket);
  const contentHash = hashMedia(input.buffer);
  const existing = await db.mediaAsset.findUnique({ where: { userId_contentHash: { userId: input.userId, contentHash } } });
  if (existing) {
    if (input.ticket && (existing.mediaType !== input.ticket.mediaType || (existing.width || 0) < 32 || (existing.height || 0) < 32))
      throw Error("This selection is not usable media of the selected type.");
    return { asset: existing, duplicate: true };
  }
  const stored = await uploadMediaFile(input);
  let retained = false;
  try {
    if (input.ticket && (stored.mediaType !== input.ticket.mediaType || stored.width < 32 || stored.height < 32))
      throw Error("This file is not usable media of the selected type (or is a tracking pixel).");
    const result = await withBusinessState(db, input.userId, async (tx, { business }) => {
      if (input.ticket) {
        if (!business?.identityLockedAt || input.ticket.businessId !== business.id || input.ticket.host !== business.approvedWebsiteHost)
          throw new BusinessPolicyError("The business changed during import. Scan again.");
        assertWebsiteImport(business, input.ticket.pageUrl);
      }
      const duplicate = await tx.mediaAsset.findUnique({ where: { userId_contentHash: { userId: input.userId, contentHash } } });
      if (duplicate) return { asset: duplicate, duplicate: true };
      const asset = await tx.mediaAsset.create({ data: {
        ...stored, userId: input.userId, businessId: business?.id,
        source: input.ticket ? "website_import" : "upload",
        sourceUrl: input.ticket ? input.finalSourceUrl || input.ticket.url : null,
        sourcePageUrl: input.ticket?.pageUrl,
        importedAt: input.ticket ? new Date() : null,
        rightsConfirmedAt: input.ticket ? new Date() : null,
        notes: input.ticket ? "Imported from your business website after rights confirmation" : stored.notes,
      } });
      return { asset, duplicate: false };
    });
    retained = !result.duplicate;
    return result;
  } finally {
    if (!retained) await Promise.allSettled([deleteObject(stored.storageKey), deleteObject(stored.thumbnailStorageKey)]);
  }
}
