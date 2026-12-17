import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Ensure the seeded SQLite file is included in Vercel serverless bundles
  outputFileTracingIncludes: {
    "/**": ["./prisma/dev.db", "./prisma/schema.prisma"],
  },
  serverExternalPackages: [
    "playwright-core",
    "@prisma/client",
    "prisma",
    "bcryptjs",
    "sharp",
    "fluent-ffmpeg",
    "@aws-sdk/client-s3",
    "stripe",
  ],
};

export default nextConfig;
