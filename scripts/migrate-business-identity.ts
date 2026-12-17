import { loadEnvConfig } from "@next/env";
import { PrismaClient } from "@prisma/client";

loadEnvConfig(process.cwd());
const db = new PrismaClient();
async function main() {
  const postgres = /^postgres(ql)?:/.test(process.env.DATABASE_URL || "");
  const columns = postgres
    ? await db.$queryRaw<Array<{ name: string }>>`SELECT column_name AS name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'BusinessProfile'`
    : await db.$queryRaw<Array<{ name: string }>>`PRAGMA table_info("BusinessProfile")`;
  if (!columns.length) throw new Error("BusinessProfile table is missing. Initialize the database first.");
  const additions = [
    ["identityLockedAt", postgres ? "TIMESTAMP(3)" : "DATETIME"],
    ["approvedWebsiteHost", "TEXT"],
    ["identityReviewReason", "TEXT"],
  ].filter(([name]) => !columns.some(column => column.name === name));
  await db.$transaction(async tx => {
    for (const [name, type] of additions) {
      // Identifiers and types come exclusively from the fixed list above.
      await tx.$executeRawUnsafe(`ALTER TABLE "BusinessProfile" ADD COLUMN "${name}" ${type}`);
    }
  });
  console.log(`Business identity migration complete: ${additions.length} nullable columns added.`);
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => db.$disconnect());
