import { loadEnvConfig } from "@next/env";
import { PrismaClient } from "@prisma/client";
loadEnvConfig(process.cwd());
const db = new PrismaClient();
async function main() {
  const date = /^postgres(ql)?:/.test(process.env.DATABASE_URL || "") ? "TIMESTAMP(3)" : "DATETIME";
  await db.$transaction(async tx => {
    await tx.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "VideoProject" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
      "businessId" TEXT NOT NULL REFERENCES "BusinessProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE,
      "name" TEXT NOT NULL, "status" TEXT NOT NULL DEFAULT 'draft',
      "briefJson" TEXT NOT NULL, "storyboardJson" TEXT NOT NULL, "contextJson" TEXT NOT NULL, "contextHash" TEXT NOT NULL,
      "source" TEXT NOT NULL, "model" TEXT, "warning" TEXT,
      "attempts" INTEGER NOT NULL DEFAULT 0, "revision" INTEGER NOT NULL DEFAULT 1,
      "validatedAt" ${date} NOT NULL, "createdAt" ${date} NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" ${date} NOT NULL
    )`);
    await tx.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "VideoProjectAsset" (
      "projectId" TEXT NOT NULL REFERENCES "VideoProject"("id") ON DELETE CASCADE ON UPDATE CASCADE,
      "assetId" TEXT NOT NULL REFERENCES "MediaAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
      PRIMARY KEY ("projectId", "assetId")
    )`);
    await tx.$executeRawUnsafe('CREATE INDEX IF NOT EXISTS "VideoProject_userId_createdAt_idx" ON "VideoProject"("userId", "createdAt")');
    await tx.$executeRawUnsafe('CREATE INDEX IF NOT EXISTS "VideoProjectAsset_assetId_idx" ON "VideoProjectAsset"("assetId")');
  });
  console.log("Storyboard tables and source-asset references are ready. Existing records were not changed.");
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => db.$disconnect());
