import { loadEnvConfig } from "@next/env";
import { PrismaClient } from "@prisma/client";

loadEnvConfig(process.cwd());
const db = new PrismaClient();

async function main() {
  const postgres = /^postgres(ql)?:\/\//i.test(process.env.DATABASE_URL || "");
  const columns = postgres
    ? await db.$queryRaw<Array<{ name: string }>>`SELECT column_name AS name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'WhatsAppConnection'`
    : await db.$queryRaw<Array<{ name: string }>>`PRAGMA table_info("WhatsAppConnection")`;

  if (!columns.length) throw new Error("WhatsAppConnection table is missing. Initialize the database first.");

  const dateType = postgres ? "TIMESTAMP(3)" : "DATETIME";
  const additions = [
    ["accessTokenEnc", "TEXT"],
    ["tokenExpiresAt", dateType],
    ["connectedVia", "TEXT"],
  ].filter(([name]) => !columns.some((column) => column.name === name));

  await db.$transaction(async (tx) => {
    for (const [name, type] of additions) {
      await tx.$executeRawUnsafe(`ALTER TABLE "WhatsAppConnection" ADD COLUMN "${name}" ${type}`);
    }
  });

  console.log(`WhatsApp Embedded Signup migration complete: ${additions.length} nullable columns added.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
