import { loadEnvConfig } from "@next/env";
import { PrismaClient } from "@prisma/client";
loadEnvConfig(process.cwd());
const db = new PrismaClient();
async function main() {
  const date = /^postgres(ql)?:/.test(process.env.DATABASE_URL || "") ? "TIMESTAMP(3)" : "DATETIME";
  await db.$transaction(async tx => {
    await tx.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "RenderJob" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
      "projectId" TEXT REFERENCES "VideoProject"("id") ON DELETE SET NULL ON UPDATE CASCADE,
      "projectRevision" INTEGER NOT NULL, "idempotencyKey" TEXT NOT NULL,
      "status" TEXT NOT NULL DEFAULT 'queued', "stage" TEXT NOT NULL DEFAULT 'queued', "progress" INTEGER NOT NULL DEFAULT 0,
      "attempts" INTEGER NOT NULL DEFAULT 0, "maxAttempts" INTEGER NOT NULL DEFAULT 3,
      "availableAt" ${date} NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "leaseToken" TEXT, "leaseExpiresAt" ${date}, "heartbeatAt" ${date}, "workerId" TEXT,
      "cancelRequested" BOOLEAN NOT NULL DEFAULT false, "lastError" TEXT,
      "planJson" TEXT NOT NULL, "contextJson" TEXT NOT NULL, "contextHash" TEXT NOT NULL,
      "assetsJson" TEXT NOT NULL, "optionsJson" TEXT NOT NULL, "stagingJson" TEXT NOT NULL DEFAULT '[]',
      "outputAssetId" TEXT REFERENCES "MediaAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE,
      "startedAt" ${date}, "completedAt" ${date},
      "createdAt" ${date} NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" ${date} NOT NULL
    )`);
    await tx.$executeRawUnsafe('CREATE UNIQUE INDEX IF NOT EXISTS "RenderJob_idempotencyKey_key" ON "RenderJob"("idempotencyKey")');
    await tx.$executeRawUnsafe('CREATE UNIQUE INDEX IF NOT EXISTS "RenderJob_outputAssetId_key" ON "RenderJob"("outputAssetId")');
    await tx.$executeRawUnsafe('CREATE INDEX IF NOT EXISTS "RenderJob_status_availableAt_idx" ON "RenderJob"("status", "availableAt")');
    await tx.$executeRawUnsafe('CREATE INDEX IF NOT EXISTS "RenderJob_userId_projectId_idx" ON "RenderJob"("userId", "projectId")');
  });
  console.log("Durable render queue is ready. Existing records were preserved.");
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => db.$disconnect());
