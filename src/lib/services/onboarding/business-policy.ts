import type { BusinessProfile } from "@prisma/client";
import { websiteUrl } from "./website";

export class BusinessPolicyError extends Error {
  readonly status = 409;
}

export function approvedHost(website: string | null | undefined): string | null {
  if (!website?.trim()) return null;
  return websiteUrl(website.trim()).hostname.replace(/^www\./, "");
}

export function identityLocked(business: Pick<BusinessProfile, "identityLockedAt" | "onboardingComplete"> | null) {
  return Boolean(business?.identityLockedAt || business?.onboardingComplete);
}

export function assertSetupOpen(business: BusinessProfile | null, confirmedAt?: Date | null) {
  if (identityLocked(business) || confirmedAt)
    throw new BusinessPolicyError("This account already has a confirmed business. Manage its profile in Settings; another business requires a separate account.");
}

export function assertIdentityUpdate(business: BusinessProfile | null, input: {
  businessName?: string; website?: string; complete?: boolean;
}) {
  if (!identityLocked(business) || !business) return;
  if (input.complete === false)
    throw new BusinessPolicyError("A confirmed business cannot be reset to restart onboarding.");
  if (input.businessName !== undefined && input.businessName.trim() !== business.businessName.trim())
    throw new BusinessPolicyError("This account is linked to " + business.businessName + ". Business name changes require a reviewed correction.");
  if (input.website !== undefined && input.website.trim() !== (business.website || "").trim()) {
    let host: string | null;
    try { host = approvedHost(input.website); } catch { host = null; }
    if (!business.approvedWebsiteHost || host !== business.approvedWebsiteHost)
      throw new BusinessPolicyError("The website must belong to the confirmed business. Adding, removing or changing its domain requires a reviewed correction.");
  }
}

export function assertWebsiteImport(business: BusinessProfile | null, url: string) {
  if (!identityLocked(business)) return;
  let host: string | null;
  try { host = approvedHost(url); } catch { host = null; }
  if (!host || host !== business?.approvedWebsiteHost)
    throw new BusinessPolicyError("Import media only from this account's approved business website. You can also upload your business logo directly.");
}

export function identityFields(website: string | null | undefined, businessName: string) {
  let host: string | null = null;
  let reviewReason: string | null = null;
  try { host = approvedHost(website); }
  catch { reviewReason = "Existing website is invalid; domain correction requires review."; }
  if (!businessName.trim() || businessName === "My Business" || businessName.endsWith("'s Business"))
    reviewReason = "Existing business name needs review before identity correction.";
  return { identityLockedAt: new Date(), approvedWebsiteHost: host, identityReviewReason: reviewReason };
}
