import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { INDUSTRY_TEMPLATE_SEEDS, RESEARCH_FIXTURES } from "./seed-ad-research";
import { extractVariablesRules } from "../src/lib/services/ads/extract";
import { computeCreativeResearchScore } from "../src/lib/services/ads/score";
import { buildEmbedText, localEmbed } from "../src/lib/services/ads/embeddings";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding Campaignly.AI POC demo data...");

  await prisma.adEmbedding.deleteMany();
  await prisma.adResearchPerformance.deleteMany();
  await prisma.adResearchAnalysis.deleteMany();
  await prisma.adResearchItem.deleteMany();
  await prisma.industryTemplate.deleteMany();
  await prisma.nurtureJob.deleteMany();
  await prisma.whatsAppMessage.deleteMany();
  await prisma.whatsAppConversation.deleteMany();
  await prisma.whatsAppConnection.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.lead.deleteMany();
  await prisma.campaign.deleteMany();
  await prisma.adCreative.deleteMany();
  await prisma.mediaAsset.deleteMany();
  await prisma.metaConnection.deleteMany();
  await prisma.subscription.deleteMany();
  await prisma.businessProfile.deleteMany();
  await prisma.contactEnquiry.deleteMany();
  await prisma.diagnosticResult.deleteMany();
  await prisma.passwordResetToken.deleteMany();
  await prisma.referralCampaign.deleteMany();
  await prisma.user.deleteMany();

  // FR-074: demo password meets 15-character minimum
  const passwordHash = await bcrypt.hash("demopassword1234", 10);

  const admin = await prisma.user.create({
    data: {
      email: "admin@campaignly.ai",
      name: "Platform Admin",
      role: "ADMIN",
      passwordHash,
      subscription: {
        create: {
          plan: "AGENCY",
          status: "ACTIVE",
          stripeCustomerId: "cus_mock_admin",
          currentPeriodEnd: new Date(Date.now() + 30 * 86400000),
        },
      },
    },
  });

  const owner = await prisma.user.create({
    data: {
      email: "owner@fitstudio.demo",
      name: "Alex Rivera",
      role: "OWNER",
      passwordHash,
      business: {
        create: {
          businessName: "Pulse Fit Studio",
          industry: "Fitness",
          category: "Gym & Personal Training",
          brandTone: "energetic",
          communicationStyle: "friendly",
          targetAudience: "Busy professionals 25-40 who want strength & conditioning",
          website: "https://pulsefit.demo",
          location: "Austin, TX",
          services: "Group classes, PT packages, nutrition coaching",
          brandColors: JSON.stringify({ primary: "#0F766E", secondary: "#F97316" }),
          onboardingStep: 5,
          onboardingComplete: true,
          aiRecommendations: JSON.stringify({
            suggestedAudience: "Adults 25–40 interested in fitness near Austin",
            suggestedBudget: 25,
          }),
        },
      },
      subscription: {
        create: {
          plan: "PRO",
          status: "ACTIVE",
          stripeCustomerId: "cus_mock_owner",
          stripeSubscriptionId: "sub_mock_owner",
          currentPeriodEnd: new Date(Date.now() + 25 * 86400000),
        },
      },
    },
  });

  const creative = await prisma.adCreative.create({
    data: {
      userId: owner.id,
      headline: "Transform your body in 30 days",
      primaryText:
        "Ready to level up? Pulse Fit Studio is here for you.\n\nWe help busy professionals get real results with group classes and PT packages. Friendly team. Clear next steps. No stress.\n\nTap Learn More to get started today.",
      description: "Pulse Fit Studio · Fitness · Austin",
      cta: "Learn More",
      variations: JSON.stringify([
        {
          headline: "Join Austin's most supportive gym community",
          primaryText: "Join Austin's most supportive gym community — free trial week.",
        },
        {
          headline: "Free trial week — limited spots",
          primaryText: "Free trial week at Pulse Fit Studio. Limited spots this month.",
        },
      ]),
      audienceConfig: JSON.stringify({ ageMin: 25, ageMax: 40, gender: "all" }),
      complianceScore: 92,
      complianceNotes: "Bradley Filter (mock): Passed Meta policy checks.",
      status: "ready",
      templateId: "fitness-lead-gen",
    },
  });

  const heroMedia = await prisma.mediaAsset.create({
    data: {
      userId: owner.id,
      filename: "studio-hero.jpg",
      mimeType: "image/jpeg",
      mediaType: "image",
      url: "https://placehold.co/1080x1080/134e4a/ecfdf5?text=Studio+Hero",
      width: 1080,
      height: 1080,
      brandApplied: true,
      placement: "feed_square",
      source: "upload",
      processingStatus: "ready",
      notes: "Seed sample image for Meta deploy",
    },
  });

  await prisma.metaConnection.create({
    data: {
      userId: owner.id,
      status: "CONNECTED",
      adAccountId: "act_100200300",
      pageId: "page_778899",
      tokenPreview: "EAAG...mock_token_expires_in_60d",
      adAccountsJson: JSON.stringify([
        { id: "act_100200300", name: "Primary Ad Account", currency: "USD" },
        { id: "act_100200301", name: "Brand Awareness Account", currency: "USD" },
      ]),
      pagesJson: JSON.stringify([
        { id: "page_778899", name: "Business Facebook Page" },
        { id: "page_778900", name: "Instagram Business Profile" },
      ]),
      connectedAt: new Date(),
    },
  });

  const campaign = await prisma.campaign.create({
    data: {
      userId: owner.id,
      adCreativeId: creative.id,
      mediaAssetId: heroMedia.id,
      name: "Austin Lead Gen — Spring Push",
      objective: "LEADS",
      status: "ACTIVE",
      localStatus: "SUBMITTED",
      metaStatus: "ACTIVE",
      budgetType: "DAILY",
      dailyBudget: 35,
      scheduleStart: new Date(Date.now() - 7 * 86400000),
      targeting: JSON.stringify({
        countries: ["US"],
        cities: ["Austin"],
        radiusKm: 25,
        ageMin: 25,
        ageMax: 40,
        interests: ["Fitness", "Gym", "Weight Training"],
      }),
      specialAdCategory: "NONE",
      resolvedLocation: "Austin, TX, USA",
      locationConfirmedAt: new Date(Date.now() - 7 * 86400000),
      placements: JSON.stringify(["feed_square", "story_reels"]),
      metaCampaignId: "meta_camp_demo001",
      metaAdSetId: "meta_adset_demo001",
      metaAdId: "meta_ad_demo001",
      metaAdAccountId: "act_100200300",
      facebookPageId: "page_778899",
      impressions: 18420,
      clicks: 642,
      conversions: 48,
      spend: 412.5,
      metricsAvailable: true,
      lastSyncedAt: new Date(),
    },
  });

  await prisma.campaign.create({
    data: {
      userId: owner.id,
      adCreativeId: creative.id,
      mediaAssetId: heroMedia.id,
      name: "Instagram Stories — Trial Offer",
      objective: "TRAFFIC",
      status: "PAUSED",
      localStatus: "SUBMITTED",
      metaStatus: "PAUSED",
      budgetType: "DAILY",
      dailyBudget: 20,
      scheduleStart: new Date(Date.now() - 3 * 86400000),
      targeting: JSON.stringify({
        countries: ["US"],
        cities: ["Austin"],
        radiusKm: 15,
        ageMin: 22,
        ageMax: 35,
      }),
      specialAdCategory: "NONE",
      resolvedLocation: "Austin, TX, USA",
      locationConfirmedAt: new Date(Date.now() - 3 * 86400000),
      placements: JSON.stringify(["story_reels"]),
      metaCampaignId: "meta_camp_demo002",
      metaAdAccountId: "act_100200300",
      facebookPageId: "page_778899",
      impressions: 5200,
      clicks: 180,
      conversions: 12,
      spend: 98.2,
      metricsAvailable: true,
      lastSyncedAt: new Date(Date.now() - 86400000),
    },
  });

  await prisma.whatsAppConnection.create({
    data: {
      userId: owner.id,
      status: "CONNECTED",
      phoneNumberId: "phone_demo_1001",
      displayNumber: "+15550001111",
      wabaId: "waba_demo_1001",
      tokenPreview: "EAAG...mock_wa_token",
      templatesReady: true,
      connectedAt: new Date(),
    },
  });

  const leads = await Promise.all([
    prisma.lead.create({
      data: {
        userId: owner.id,
        campaignId: campaign.id,
        name: "Jordan Lee",
        email: "jordan.lee@email.com",
        phone: "+15125550142",
        status: "CONVERSION_READY",
        score: 82,
        category: "hot",
        engagementLevel: "high",
        notes: "Asked about evening PT packages",
        optIn: true,
        doNotContact: false,
        readyNotifiedAt: new Date(Date.now() - 3600000),
        metaLeadId: "meta_lead_jordan",
      },
    }),
    prisma.lead.create({
      data: {
        userId: owner.id,
        campaignId: campaign.id,
        name: "Sam Patel",
        email: "sam.patel@email.com",
        phone: "+15125550198",
        status: "NURTURING",
        score: 48,
        category: "warm",
        engagementLevel: "medium",
        optIn: true,
        doNotContact: false,
        metaLeadId: "meta_lead_sam",
      },
    }),
    prisma.lead.create({
      data: {
        userId: owner.id,
        campaignId: campaign.id,
        name: "Casey Morgan",
        email: "casey.m@email.com",
        phone: "+15125550110",
        status: "NEW",
        score: 10,
        category: "new",
        engagementLevel: "low",
        optIn: true,
        doNotContact: false,
        metaLeadId: "meta_lead_casey",
      },
    }),
    prisma.lead.create({
      data: {
        userId: owner.id,
        campaignId: campaign.id,
        name: "Taylor Brooks",
        email: "taylor.b@email.com",
        phone: "+15125550177",
        status: "QUALIFIED",
        score: 61,
        category: "warm",
        engagementLevel: "medium",
        optIn: true,
        doNotContact: false,
        metaLeadId: "meta_lead_taylor",
      },
    }),
  ]);

  const conv = await prisma.whatsAppConversation.create({
    data: {
      userId: owner.id,
      leadId: leads[0].id,
      status: "AI_ACTIVE",
      leadScore: 82,
      sentiment: "positive",
      intent: "purchase_ready",
      serviceWindowExpiresAt: new Date(Date.now() + 20 * 3600000),
      intentConfidence: 90,
      escalateToOwner: true,
      followUpDelayHours: 0,
      readyForConversion: true,
      scoringBreakdown: JSON.stringify({
        intentLabel: "Purchase / book intent",
        sentimentScore: 36,
        behavioralSignals: [
          { id: "buy_signal", label: "Explicit booking/purchase language", weight: 20 },
          { id: "pos_tone", label: "Positive sentiment markers", weight: 8 },
          { id: "urgency", label: "Urgency language", weight: 7 },
        ],
        scoringBreakdown: {
          intentContribution: 28,
          sentimentContribution: 4,
          signalContribution: 12,
          previousScore: 60,
        },
        leadScoreDelta: 22,
        followUpDelayHours: 0,
        escalateToOwner: true,
      }),
      messages: {
        create: [
          {
            direction: "outbound",
            sender: "AI",
            content:
              "Hi Jordan! Thanks for your interest in Pulse Fit Studio. I'm the assistant for our fitness team — happy to answer questions or help you book. What are you looking for right now?",
          },
          {
            direction: "inbound",
            sender: "LEAD",
            content: "Hi! I'm interested in evening personal training. What's the price?",
          },
          {
            direction: "outbound",
            sender: "AI",
            content:
              "Happy to help with pricing! Most clients start with our starter package. Would you like a quick call, or should I send a simple breakdown here?",
          },
          {
            direction: "inbound",
            sender: "LEAD",
            content: "Yes, I'd like to book a call this week if available.",
          },
          {
            direction: "outbound",
            sender: "AI",
            content:
              "Perfect — you look conversion-ready. I’ve notified the team to take over. What time works best for a quick call today?",
          },
        ],
      },
    },
  });

  await prisma.whatsAppConversation.create({
    data: {
      userId: owner.id,
      leadId: leads[1].id,
      status: "AI_ACTIVE",
      leadScore: 48,
      sentiment: "neutral",
      intent: "information",
      intentConfidence: 75,
      escalateToOwner: false,
      followUpDelayHours: 24,
      serviceWindowExpiresAt: new Date(Date.now() + 12 * 3600000),
      readyForConversion: false,
      scoringBreakdown: JSON.stringify({
        intentLabel: "Information seeking",
        sentimentScore: 0,
        behavioralSignals: [
          { id: "asked_question", label: "Asked a question (active engagement)", weight: 5 },
        ],
        scoringBreakdown: {
          intentContribution: 8,
          sentimentContribution: 0,
          signalContribution: 2,
          previousScore: 40,
        },
        leadScoreDelta: 8,
        followUpDelayHours: 24,
        escalateToOwner: false,
      }),
      messages: {
        create: [
          {
            direction: "outbound",
            sender: "AI",
            content:
              "Hi Sam! Thanks for your interest in Pulse Fit Studio. What are you looking for right now?",
          },
          {
            direction: "inbound",
            sender: "LEAD",
            content: "Just exploring options for now.",
          },
          {
            direction: "outbound",
            sender: "AI",
            content:
              "Glad you asked. Quick question so I can personalize this: are you looking to start this month, or still comparing options?",
          },
        ],
      },
    },
  });

  await prisma.mediaAsset.create({
    data: {
      userId: owner.id,
      filename: "trial-reel.mp4",
      mimeType: "video/mp4",
      mediaType: "video",
      url: "/samples/demo-promo.mp4",
      width: 1280,
      height: 720,
      durationSec: 5,
      captions: "Free trial week. Book today. Limited spots.",
      captionTrackUrl: null,
      brandApplied: true,
      source: "upload",
      processingStatus: "ready",
      notes: "Seed sample video — playable demo clip with subtitle support",
    },
  });

  await prisma.notification.createMany({
    data: [
      {
        userId: owner.id,
        type: "conversion_ready",
        title: "Lead ready to convert",
        message: "Jordan Lee scored 82 and asked to book a call. Take over in WhatsApp.",
      },
      {
        userId: owner.id,
        type: "campaign",
        title: "Campaign metrics synced",
        message: "Austin Lead Gen — Spring Push updated from Meta (mock sync).",
      },
      {
        userId: admin.id,
        type: "system",
        title: "Welcome Admin",
        message: "Platform operations dashboard is ready.",
      },
    ],
  });

  // Incomplete onboarding user for resume demo
  await prisma.user.create({
    data: {
      email: "newbie@demo.com",
      name: "New Business Owner",
      role: "OWNER",
      passwordHash,
      business: {
        create: {
          businessName: "Glow Beauty Bar",
          industry: "Beauty",
          category: "Salon",
          brandTone: "luxury",
          communicationStyle: "friendly",
          onboardingStep: 3,
          onboardingComplete: false,
          location: "Dallas, TX",
        },
      },
      subscription: {
        create: {
          plan: "TRIAL",
          status: "TRIALING",
          trialEndsAt: new Date(Date.now() + 10 * 86400000),
        },
      },
    },
  });

  await prisma.contactEnquiry.create({
    data: {
      name: "Morgan Ellis",
      email: "morgan@localbiz.com",
      company: "LocalBiz Co",
      message: "Interested in a demo for our ecommerce brand.",
      source: "contact",
    },
  });

  await prisma.diagnosticResult.create({
    data: {
      businessName: "Pulse Fit Studio",
      industry: "Fitness",
      email: "owner@fitstudio.demo",
      monthlySpend: 450,
      score: 72,
      recommendations: JSON.stringify([
        "Tighten creative claims for Meta policy",
        "Add WhatsApp follow-up within 4 hours for hot leads",
        "Test a local-services template alongside fitness lead gen",
      ]),
    },
  });

  await prisma.referralCampaign.createMany({
    data: [
      {
        name: "Partner agencies Q1",
        code: "AGENCY25",
        channel: "partners",
        clicks: 420,
        signups: 38,
        active: true,
      },
      {
        name: "Fitness Facebook group",
        code: "FITLAUNCH",
        channel: "social",
        clicks: 890,
        signups: 61,
        active: true,
      },
      {
        name: "Inactive email drip",
        code: "WINBACK",
        channel: "email",
        clicks: 120,
        signups: 4,
        active: false,
      },
    ],
  });

  await prisma.adCreative.create({
    data: {
      userId: owner.id,
      headline: "Book your free trial this week",
      primaryText:
        "Limited free trial week at Pulse Fit Studio. Friendly coaches. Clear plan. Tap Book Now.",
      description: "Pulse Fit · Trial",
      cta: "Book Now",
      variations: JSON.stringify([]),
      audienceConfig: JSON.stringify({ ageMin: 22, ageMax: 45, gender: "all" }),
      complianceScore: 88,
      complianceNotes: "Bradley Filter (mock): Softened absolute claims.",
      status: "ready",
      templateId: "fitness-lead-gen",
    },
  });

  await prisma.mediaAsset.create({
    data: {
      userId: owner.id,
      filename: "feed-square-branded.jpg",
      mimeType: "image/jpeg",
      mediaType: "image",
      url: "https://placehold.co/1080x1080/f97316/ffffff?text=Branded+Feed",
      width: 1080,
      height: 1080,
      brandApplied: true,
      captions: "Brand kit applied · primary teal + orange accent",
      source: "brand",
      placement: "feed_square",
      processingStatus: "ready",
      notes: "Seed branded placement variant",
    },
  });

  // System industry templates (shared, userId null)
  for (const t of INDUSTRY_TEMPLATE_SEEDS) {
    await prisma.industryTemplate.create({
      data: {
        userId: null,
        slug: t.slug,
        name: t.name,
        industry: t.industry,
        audiencesJson: JSON.stringify(t.audiences),
        problemsJson: JSON.stringify(t.problems),
        desiresJson: JSON.stringify(t.desires),
        anglesJson: JSON.stringify(t.angles),
        hookCategoriesJson: JSON.stringify(t.hookCategories),
        offerTypesJson: JSON.stringify(t.offerTypes),
        ctasJson: JSON.stringify(t.ctas),
        creativeFormatsJson: JSON.stringify(t.creativeFormats),
        funnelStrategiesJson: JSON.stringify(t.funnelStrategies),
        complianceNotesJson: JSON.stringify(t.complianceNotes),
        isSystem: true,
      },
    });
  }

  // Research fixtures scoped to demo owner tenant
  for (const f of RESEARCH_FIXTURES) {
    const variables = extractVariablesRules({
      headline: f.headline,
      primaryText: f.primaryText,
      description: f.description,
      cta: f.cta,
      industry: f.industry,
      creativeFormat: f.creativeFormat,
    });
    const research = computeCreativeResearchScore({
      headline: f.headline,
      primaryText: f.primaryText,
      cta: f.cta,
      creativeFormat: f.creativeFormat,
      variables,
    });
    const embedTextValue = buildEmbedText({
      headline: f.headline,
      primaryText: f.primaryText,
      industry: f.industry,
      offer: variables.offer,
      angle: variables.marketingAngle,
      hook: variables.hook,
      audience: variables.targetAudience,
    });
    const vector = localEmbed(embedTextValue);

    await prisma.adResearchItem.create({
      data: {
        userId: owner.id,
        sourceType: f.sourceType,
        externalId: f.externalId,
        name: f.name,
        industry: f.industry,
        advertiser: f.advertiser,
        headline: f.headline,
        primaryText: f.primaryText,
        description: f.description || null,
        cta: f.cta,
        country: f.country,
        platformsJson: JSON.stringify(f.platforms),
        creativeFormat: f.creativeFormat,
        language: "en",
        notes: f.notes || null,
        status: "active",
        researchScore: research.score,
        verifiedScore: null,
        evidenceType: "public_observation",
        analysis: {
          create: {
            variablesJson: JSON.stringify(variables),
            source: "rules",
          },
        },
        embedding: {
          create: {
            embedText: embedTextValue,
            vectorJson: JSON.stringify(vector),
            dimensions: vector.length,
            industry: f.industry,
            hookCategory: variables.hookCategory || null,
            creativeFormat: f.creativeFormat,
            funnelStage: variables.funnelStage || null,
            language: "en",
            evidenceType: "public_observation",
          },
        },
      },
    });
  }

  console.log("Seed complete.");
  console.log("Demo accounts:");
  console.log("  owner@fitstudio.demo / demopassword1234  (business owner)");
  console.log("  admin@campaignly.ai / demopassword1234   (admin)");
  console.log("  newbie@demo.com / demopassword1234       (incomplete onboarding)");
  console.log("  Continue with Google → google.demo@campaignly.ai (created on first click)");
  console.log(`  Conversation id sample: ${conv.id}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
