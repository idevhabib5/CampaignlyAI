import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());
const require = createRequire(import.meta.url);
const url = process.env.DATABASE_URL?.trim() || "file:./dev.db";
const shared = /^postgres(ql)?:\/\//i.test(url);
if (!shared && !url.startsWith("file:")) throw new Error("Unsupported DATABASE_URL");
const schema = shared ? "prisma/schema.postgres.prisma" : "prisma/schema.prisma";
if (shared) {
  const source = readFileSync("prisma/schema.prisma", "utf8");
  const pg = source.replace(/provider\s*=\s*"sqlite"/, 'provider = "postgresql"');
  if (pg === source) throw new Error("Expected SQLite source schema");
  writeFileSync(schema, pg);
}
function prisma(...args) {
  execFileSync(process.execPath, [require.resolve("prisma"), ...args, "--schema", schema], {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: url },
  });
}
if (process.argv.includes("--schema-only")) {
  prisma("validate");
} else {
  prisma("generate");
  // Never change shared production tables during a build.
  if (!shared && process.argv.includes("--vercel")) {
    console.warn("Using temporary SQLite. Configure PostgreSQL for persistent sign-in.");
    prisma("db", "push", "--skip-generate");
    execFileSync(process.execPath, ["scripts/seed-viva.cjs"], {
      stdio: "inherit", env: { ...process.env, DATABASE_URL: url },
    });
  }
}
