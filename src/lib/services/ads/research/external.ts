/** Stub adapters — Foreplay / Minea are unavailable in Phase 1. */

export type ExternalProvider = "foreplay" | "minea";

export function getExternalProviderStatus(provider: ExternalProvider) {
  return {
    provider,
    available: false as const,
    status: "unavailable" as const,
    message:
      provider === "foreplay"
        ? "Foreplay integration is not configured in this release. Use Meta Ad Library or manual examples."
        : "Minea integration is not configured in this release. Use Meta Ad Library or manual examples.",
  };
}

export async function searchExternalProvider(
  provider: ExternalProvider,
  query: string
): Promise<{
  available: false;
  status: "unavailable";
  message: string;
  hits: [];
}> {
  void query;
  const status = getExternalProviderStatus(provider);
  return { ...status, hits: [] };
}
