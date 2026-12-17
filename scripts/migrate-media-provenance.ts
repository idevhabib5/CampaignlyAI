import { loadEnvConfig } from "@next/env";
import { PrismaClient } from "@prisma/client";
loadEnvConfig(process.cwd());
const db = new PrismaClient();
async function main() {
  const pg = /^postgres(ql)?:/.test(process.env.DATABASE_URL || "");
  const date = pg ? "TIMESTAMP(3)" : "DATETIME";
  const columns = pg
    ? await db.$queryRaw<Array<{ name: string }>>`SELECT column_name AS name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'MediaAsset'`
    : await db.$queryRaw<Array<{ name: string }>>`PRAGMA table_info("MediaAsset")`;
  if (!columns.length) throw Error("Initialize the database first.");
  const additions = [
    ["businessId", 'TEXT REFERENCES "BusinessProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE'],
    ["contentHash", "TEXT"], ["sizeBytes", "INTEGER"], ["durationMs", "INTEGER"], ["hasAudio", "BOOLEAN"], ["rotation", "INTEGER"],
    ["sourceUrl", "TEXT"], ["sourcePageUrl", "TEXT"], ["importedAt", date], ["rightsConfirmedAt", date], ["inspectedAt", date],
    ["analysisJson", "TEXT"], ["thumbnailUrl", "TEXT"], ["thumbnailStorageKey", "TEXT"],
  ].filter(([name]) => !columns.some(column => column.name === name));
  await db.$transaction(async tx => {
    for (const [name, type] of additions) await tx.$executeRawUnsafe(`ALTER TABLE "MediaAsset" ADD COLUMN "${name}" ${type}`);
    await tx.$executeRawUnsafe('CREATE UNIQUE INDEX IF NOT EXISTS "MediaAsset_userId_contentHash_key" ON "MediaAsset"("userId", "contentHash")');
    await tx.$executeRawUnsafe('UPDATE "MediaAsset" SET "businessId" = (SELECT "id" FROM "BusinessProfile" WHERE "BusinessProfile"."userId" = "MediaAsset"."userId") WHERE "businessId" IS NULL');
  });
  console.log(`Media migration complete: ${additions.length} nullable columns added. Existing assets retain their files; metadata remains unverified until inspected.`);
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => db.$disconnect());
