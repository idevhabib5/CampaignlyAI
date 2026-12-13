import { RESEARCH_FIXTURES } from "./fixtures";

export type AdLibrarySearchHit = {
  externalId: string;
  advertiser: string;
  headline: string;
  primaryText: string;
  description?: string;
  cta: string;
  industry?: string;
  country: string;
  creativeFormat: string;
  platforms: string[];
  sourceUrl?: string;
  live: boolean;
};

function getAdLibraryToken() {
  return (
    process.env.META_AD_LIBRARY_ACCESS_TOKEN?.trim() ||
    process.env.META_ACCESS_TOKEN?.trim() ||
    ""
  );
}

export function isAdLibraryLiveConfigured() {
  return Boolean(getAdLibraryToken()) && process.env.USE_MOCK_META === "false";
}

/** Fixture search when credentials are missing. */
export function searchAdLibraryFixtures(query: string, industry?: string): AdLibrarySearchHit[] {
  const q = query.toLowerCase().trim();
  return RESEARCH_FIXTURES.filter((f) => f.sourceType === "META_AD_LIBRARY")
    .filter((f) => {
      if (industry && f.industry !== industry) return false;
      if (!q) return true;
      const hay = `${f.headline} ${f.primaryText} ${f.advertiser} ${f.industry}`.toLowerCase();
      return hay.includes(q) || q.split(/\s+/).some((t) => t.length > 2 && hay.includes(t));
    })
    .map((f) => ({
      externalId: f.externalId,
      advertiser: f.advertiser,
      headline: f.headline,
      primaryText: f.primaryText,
      description: f.description,
      cta: f.cta,
      industry: f.industry,
      country: f.country,
      creativeFormat: f.creativeFormat,
      platforms: f.platforms,
      sourceUrl: `https://www.facebook.com/ads/library/?id=${f.externalId}`,
      live: false,
    }));
}

/**
 * Official Graph Ad Library API adapter.
 * Live only when token + USE_MOCK_META=false; otherwise fixtures + credentialsRequired.
 */
export async function searchMetaAdLibrary(input: {
  query: string;
  country?: string;
  industry?: string;
  limit?: number;
}): Promise<{
  hits: AdLibrarySearchHit[];
  mode: "live" | "fixture";
  credentialsRequired: boolean;
  message?: string;
}> {
  if (!isAdLibraryLiveConfigured()) {
    return {
      hits: searchAdLibraryFixtures(input.query, input.industry).slice(0, input.limit ?? 20),
      mode: "fixture",
      credentialsRequired: true,
      message:
        "Meta Ad Library credentials required. Set META_AD_LIBRARY_ACCESS_TOKEN (or META_ACCESS_TOKEN) and USE_MOCK_META=false for live search. Showing fixtures.",
    };
  }

  const token = getAdLibraryToken();
  const country = input.country || "AU";
  const params = new URLSearchParams({
    search_terms: input.query || "fitness",
    ad_reached_countries: JSON.stringify([country]),
    ad_type: "ALL",
    fields: "id,ad_creative_bodies,ad_creative_link_titles,ad_creative_link_descriptions,page_name,publisher_platforms",
    limit: String(input.limit ?? 20),
    access_token: token,
  });

  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/ads_archive?${params.toString()}`);
    if (!res.ok) {
      const err = await res.text().catch(() => "");
      return {
        hits: searchAdLibraryFixtures(input.query, input.industry),
        mode: "fixture",
        credentialsRequired: true,
        message: `Ad Library API error (${res.status}). Falling back to fixtures. ${err.slice(0, 160)}`,
      };
    }

    const data = (await res.json()) as {
      data?: Array<{
        id?: string;
        page_name?: string;
        ad_creative_bodies?: string[];
        ad_creative_link_titles?: string[];
        ad_creative_link_descriptions?: string[];
        publisher_platforms?: string[];
      }>;
    };

    const hits: AdLibrarySearchHit[] = (data.data || []).map((row) => ({
      externalId: row.id || `live_${Math.random().toString(36).slice(2)}`,
      advertiser: row.page_name || "Unknown advertiser",
      headline: row.ad_creative_link_titles?.[0] || "Untitled",
      primaryText: row.ad_creative_bodies?.[0] || "",
      description: row.ad_creative_link_descriptions?.[0],
      cta: "Learn More",
      industry: input.industry,
      country,
      creativeFormat: "static",
      platforms: row.publisher_platforms || ["facebook"],
      sourceUrl: row.id ? `https://www.facebook.com/ads/library/?id=${row.id}` : undefined,
      live: true,
    }));

    return { hits, mode: "live", credentialsRequired: false };
  } catch (err) {
    return {
      hits: searchAdLibraryFixtures(input.query, input.industry),
      mode: "fixture",
      credentialsRequired: true,
      message: `Ad Library request failed: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}
