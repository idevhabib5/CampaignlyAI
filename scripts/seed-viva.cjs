// Add only the viva workspace to the bundled SQLite database.
const { PrismaClient } = require("@prisma/client");
const db = new PrismaClient();

async function seed() {
  if (!process.env.DATABASE_URL?.startsWith("file:")) {
    throw new Error("Viva seed requires a local SQLite file");
  }
  const id = "campaignly-viva-owner-v1";
  const email = "viva@campaignly.example";
  const existing = await db.user.findUnique({ where: { email } });
  if (existing && existing.id !== id) throw new Error("Viva email already in use");
  await db.user.upsert({
    where: { id },
    update: {},
    create: {
      id, email, name: "Studio Owner", role: "OWNER",
      passwordHash: "$2b$12$CoGf2fwXBsGwOkzOBdLcjuUHt7cXD0szZQAxplbavASEt.M1q3HzC",
      business: { create: {
        id: "campaignly-viva-profile-v1",
        businessName: "Momentum Fitness", industry: "Fitness",
        category: "Fitness studio", location: "Melbourne, Australia",
        services: "A$25 seven-day introductory pass. Beginner classes run Monday to Friday at 7 am and 6 pm. The studio owner confirms bookings.",
        targetAudience: "Local adults and beginners", brandTone: "friendly",
        onboardingStep: 4, onboardingComplete: true,
      } },
      subscription: { create: {
        plan: "PRO", status: "TRIALING",
        trialEndsAt: new Date(Date.now() + 14 * 86400000),
      } },
    },
  });
  console.log("Viva owner workspace ready");
}
seed().catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => db.$disconnect());
