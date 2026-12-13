export type ResearchFixture = {
  externalId: string;
  sourceType: "META_AD_LIBRARY" | "MANUAL";
  name: string;
  industry: string;
  advertiser: string;
  headline: string;
  primaryText: string;
  description?: string;
  cta: string;
  country: string;
  creativeFormat: string;
  platforms: string[];
  notes?: string;
};

export const RESEARCH_FIXTURES: ResearchFixture[] = [
  {
    externalId: "fixture_adlib_fit_001",
    sourceType: "META_AD_LIBRARY",
    name: "30-day strength challenge",
    industry: "Fitness",
    advertiser: "Metro Strength Co",
    headline: "Busy schedule? Still get stronger.",
    primaryText:
      "Our 30-day strength challenge is built for professionals who train before work. Small groups. Clear programming. Book a free intro session this week.",
    description: "Free intro · Limited spots",
    cta: "Learn More",
    country: "AU",
    creativeFormat: "ugc",
    platforms: ["facebook", "instagram"],
  },
  {
    externalId: "fixture_adlib_ecom_001",
    sourceType: "META_AD_LIBRARY",
    name: "Free shipping bestsellers",
    industry: "Ecommerce",
    advertiser: "Harbour Home Goods",
    headline: "Free shipping on bestsellers ends Sunday",
    primaryText:
      "Stock up on the pieces customers reorder most. Free shipping this week on bestsellers — tap to shop the bundle.",
    cta: "Shop Now",
    country: "AU",
    creativeFormat: "carousel",
    platforms: ["facebook", "instagram"],
  },
  {
    externalId: "fixture_adlib_re_001",
    sourceType: "META_AD_LIBRARY",
    name: "Free home valuation",
    industry: "Real Estate",
    advertiser: "Northside Realty",
    headline: "Wondering what your home is worth?",
    primaryText:
      "Get a free, no-obligation valuation from a local agent who knows your suburb. Request yours in under two minutes.",
    cta: "Get Quote",
    country: "AU",
    creativeFormat: "static",
    platforms: ["facebook", "instagram"],
  },
  {
    externalId: "fixture_manual_beauty_001",
    sourceType: "MANUAL",
    name: "Glow package booking",
    industry: "Beauty",
    advertiser: "Manual example",
    headline: "Book your spring glow package",
    primaryText:
      "Facial + brow shape packages designed for event-ready skin. Online booking open for next week — evening slots available.",
    cta: "Book Now",
    country: "AU",
    creativeFormat: "static",
    platforms: ["instagram"],
    notes: "Manual research example for Beauty booking angles",
  },
  {
    externalId: "fixture_adlib_edu_001",
    sourceType: "META_AD_LIBRARY",
    name: "Free career demo class",
    industry: "Education",
    advertiser: "SkillBridge Academy",
    headline: "Try a free demo class this week",
    primaryText:
      "Explore our part-time upskilling programs with a live demo. See the curriculum, meet instructors, and ask about flexible payment plans.",
    cta: "Sign Up",
    country: "AU",
    creativeFormat: "video",
    platforms: ["facebook", "instagram"],
  },
];
