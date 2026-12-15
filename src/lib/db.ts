import { PrismaClient } from "@prisma/client";
import fs from "fs";
import path from "path";

/**
 * Vercel serverless has a read-only filesystem except /tmp.
 * Copy the seeded SQLite DB into /tmp on cold start so Prisma can open it.
 */
function resolveDatabaseUrl(): string {
  const configured = process.env.DATABASE_URL?.trim();
  // All Vercel functions must see the same users, profiles and drafts.
  if (configured && /^postgres(ql)?:\/\//i.test(configured)) return configured;

  if (process.env.VERCEL) {
    const tmpDb = "/tmp/campaignly.db";
    const bundledDb = path.join(process.cwd(), "prisma", "dev.db");

    try {
      if (!fs.existsSync(tmpDb) && fs.existsSync(bundledDb)) {
        fs.copyFileSync(bundledDb, tmpDb);
      }
    } catch (error) {
      console.error("Failed to prepare SQLite database on Vercel:", error);
    }

    return `file:${tmpDb}`;
  }

  return configured || "file:./dev.db";
}

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient | undefined };

function createPrismaClient() {
  return new PrismaClient({
    datasources: {
      db: {
        url: resolveDatabaseUrl(),
      },
    },
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });
}

// Reuse the client across hot reloads and warm serverless invocations on the same instance.
const cached = globalForPrisma.prisma;
export const prisma = cached?.onboardingWorkspace ? cached : createPrismaClient();

globalForPrisma.prisma = prisma;
