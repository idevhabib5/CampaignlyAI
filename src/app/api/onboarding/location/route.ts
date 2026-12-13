export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { requireSession } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/api";

export type LocationSuggestion = {
  displayName: string;
  lat: string;
  lon: string;
};

const UA = "CampaignlyAI/1.0 (onboarding location search; contact=support@campaignly.ai)";

/**
 * Authenticated Nominatim proxy for M01 location search.
 * Free OpenStreetMap geocoding — no Google Places key required.
 */
export async function GET(req: Request) {
  try {
    await requireSession();
    const url = new URL(req.url);
    const q = (url.searchParams.get("q") || "").trim();
    if (q.length < 2) {
      return jsonOk({ results: [] as LocationSuggestion[] });
    }
    if (q.length > 120) {
      return jsonError("Query too long", 400);
    }

    const nominatim = new URL("https://nominatim.openstreetmap.org/search");
    nominatim.searchParams.set("q", q);
    nominatim.searchParams.set("format", "json");
    nominatim.searchParams.set("addressdetails", "0");
    nominatim.searchParams.set("limit", "6");

    const res = await fetch(nominatim.toString(), {
      headers: {
        Accept: "application/json",
        "User-Agent": UA,
      },
      next: { revalidate: 0 },
    });

    if (!res.ok) {
      return jsonError("Location search temporarily unavailable", 502);
    }

    const data = (await res.json()) as Array<{
      display_name?: string;
      lat?: string;
      lon?: string;
    }>;

    const results: LocationSuggestion[] = (data || [])
      .filter((row) => row.display_name)
      .map((row) => ({
        displayName: String(row.display_name),
        lat: String(row.lat || ""),
        lon: String(row.lon || ""),
      }));

    return jsonOk({ results });
  } catch (error) {
    return handleApiError(error);
  }
}
