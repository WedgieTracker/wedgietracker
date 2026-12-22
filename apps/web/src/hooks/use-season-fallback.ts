import { useTRPC } from "~/trpc/react";
import { useQuery } from "@tanstack/react-query";

/** What to show and ask for before the opening season is known. */
export const DEFAULT_SEASON = "2026/27";

/**
 * The season a page opens on. `previousSeason` is only set while the current season has no wedgies
 * yet, so a brand-new season still shows useful data instead of an empty page.
 */
export function useSeasonFallback() {
  const api = useTRPC();
  const { data, isLoading } = useQuery(api.season.getOpening.queryOptions());
  const previousSeason = data?.previousSeason ?? null;

  return {
    /** Unknown until loaded. */
    openingSeason: previousSeason ?? data?.currentSeason,
    previousSeason,
    isLoading,
  };
}
