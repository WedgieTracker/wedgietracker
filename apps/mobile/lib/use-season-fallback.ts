import { useTRPC } from "@/lib/api";
import { useQuery } from "@tanstack/react-query";

/** What to ask for before the opening season is known. */
export const DEFAULT_SEASON = "2026/27";

/**
 * Port of apps/web/src/hooks/use-season-fallback.ts: the season a screen opens on.
 * `previousSeason` is only set while the current season has no wedgies yet, so
 * the screen is not empty at the start of a season.
 */
export function useSeasonFallback() {
  const api = useTRPC();
  const { data, isPending, isError, refetch } = useQuery(
    api.season.getOpening.queryOptions(),
  );
  const previousSeason = data?.previousSeason ?? null;

  return {
    /** Unknown until loaded. */
    openingSeason: previousSeason ?? data?.currentSeason,
    previousSeason,
    isLoading: isPending,
    isError,
    refetch,
  };
}
