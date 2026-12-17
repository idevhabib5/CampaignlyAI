import { loadEnvConfig } from "@next/env";
import { PrismaClient } from "@prisma/client";
import { withBusinessState } from "../src/lib/services/onboarding/business-state";

loadEnvConfig(process.cwd());
const db = new PrismaClient();
async function main() {
  const users = await db.user.findMany({
    where: { OR: [
      { business: { is: { onboardingComplete: true } } },
      { business: { is: { identityLockedAt: { not: null } } } },
      { onboarding: { is: { confirmedAt: { not: null } } } },
    ] }, select: { id: true },
  });
  let repaired = 0, review = 0;
  for (const { id } of users) {
    try {
      const state = await withBusinessState(db, id, async (_tx, state) => state);
      repaired++;
      if (state.business?.identityReviewReason) {
        review++;
        console.log(JSON.stringify({ userId: id, reviewReason: state.business.identityReviewReason }));
      }
    } catch (error) {
      review++;
      console.error(JSON.stringify({ userId: id, error: error instanceof Error ? error.message : "Repair failed" }));
    }
  }
  console.log(JSON.stringify({ checked: users.length, reconciled: repaired, needsReview: review }));
  if (review) process.exitCode = 1;
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => db.$disconnect());
