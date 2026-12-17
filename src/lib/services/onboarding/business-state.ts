import { Prisma, type PrismaClient } from "@prisma/client";
import { BusinessPolicyError, identityFields } from "./business-policy";

/** Serialize all identity writes on the owner row, including first confirmation.
 * Keep network/AI calls outside this short transaction. */
export async function withBusinessState<T>(db: PrismaClient, userId: string,
  work: (tx: Prisma.TransactionClient, state: Awaited<ReturnType<typeof reconcile>>) => Promise<T>,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await db.$transaction(async (tx) => {
        await tx.user.update({ where: { id: userId }, data: { updatedAt: new Date() } });
        return work(tx, await reconcile(tx, userId));
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 10000, timeout: 10000 });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034" && attempt < 2) continue;
      throw error;
    }
  }
}

async function reconcile(tx: Prisma.TransactionClient, userId: string) {
  let business = await tx.businessProfile.findUnique({ where: { userId } });
  let workspace = await tx.onboardingWorkspace.findUnique({ where: { userId } });
  if (!business && workspace?.confirmedAt)
    throw new BusinessPolicyError("Your confirmed business profile is missing and needs review. Setup cannot be restarted.");
  if (business && (business.identityLockedAt || business.onboardingComplete || workspace?.confirmedAt)) {
    if (!business.identityLockedAt || !business.onboardingComplete) {
      business = await tx.businessProfile.update({ where: { userId }, data: {
        ...(!business.identityLockedAt ? identityFields(business.website, business.businessName) : {}),
        onboardingComplete: true,
      } });
    }
    if (!workspace?.confirmedAt) workspace = await tx.onboardingWorkspace.upsert({
      where: { userId },
      create: { userId, confirmedAt: business.identityLockedAt },
      // Preserve drafts and generated outputs for recovery/audit.
      update: { confirmedAt: business.identityLockedAt },
    });
  }
  return { business, workspace };
}
