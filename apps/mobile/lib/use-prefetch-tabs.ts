import { useEffect } from "react";

import { useTRPC } from "@/lib/api";
import { DEFAULT_SEASON, useSeasonFallback } from "@/lib/use-season-fallback";
import { useQueryClient } from "@tanstack/react-query";

/**
 * Warms the cache for every tab while Home is on screen.
 *
 * Tabs mount lazily, so each one's first query used to start the moment it was
 * opened. The screen showed the loader for exactly as long as that request
 * took, which on a good connection is a few frames: a visible flash on the
 * first visit to each tab and never again. With the data already cached, a
 * first visit renders the content straight away.
 *
 * The inputs must match each screen's own query exactly, or the prefetch
 * fills a cache entry nobody reads. Both list screens open on the same season
 * this computes, see `openingSeason` in use-season-fallback.ts.
 */
export function usePrefetchTabs(): void {
  const api = useTRPC();
  const queryClient = useQueryClient();
  const { openingSeason, isLoading } = useSeasonFallback();
  const season = openingSeason ?? DEFAULT_SEASON;

  useEffect(() => {
    if (isLoading) return;
    void queryClient.prefetchQuery(api.wedgie.getAll.queryOptions());
    void queryClient.prefetchQuery(
      api.wedgie.getBySeason.queryOptions({ season }),
    );
    void queryClient.prefetchQuery(
      api.wedgie.getSeasonStandings.queryOptions({
        season,
        includeOpponents: true,
      }),
    );
    void queryClient.prefetchQuery(api.wedgie.getNerdStats.queryOptions());
  }, [api, isLoading, season, queryClient]);
}
