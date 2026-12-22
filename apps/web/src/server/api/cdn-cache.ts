import { CACHE_TAGS } from "~/server/cache";

/**
 * Public read queries that every visitor, the iOS app and every TRMNL install
 * read. Vercel's CDN serves them without invoking the function, so this
 * traffic costs no function CPU.
 *
 * Every procedure here must return the same data for every caller with the
 * same input (the input is part of the URL, so the CDN keys on it): no
 * session, header or cookie dependent branches. Each one must also be cached
 * under the `wedgie-data` tag, which every wedgie write purges, so a new or
 * edited wedgie shows at once, or under `coffees` for the coffee queries,
 * which every coffee write purges (the app reads them straight after buying).
 * Responses carry both tags, so a batch mixing the two is purged by either. A batch with a query
 * from GAME_DATA_PATHS also carries `game-data`, the only tag a routine game update purges.
 */
export const CDN_CACHEABLE_PATHS: ReadonlySet<string> = new Set([
  "admin.getGlobal",
  "donations.getSeasonCoffees",
  "donations.getCoffeeBoard",
  "season.getAll",
  "season.getAllWithStats",
  "season.getAllWithGameCount",
  "season.getSeasonalProgressChartData",
  "wedgie.getAll",
  "wedgie.getBySeason",
  "wedgie.getByPlayer",
  "wedgie.getByType",
  "wedgie.getLatest",
  "wedgie.getLatestWedgies",
  "wedgie.getStats",
  "wedgie.getHostedWedgies",
  "wedgie.getTopStandings",
  "wedgie.getSeasonStandings",
  "wedgie.getNerdStats",
  "wedgie.getNerdExtras",
  "wedgie.getPaceBreakdown",
  "wedgie.getTotalWedgies",
]);

/**
 * Only Vercel's CDN reads this header; it is stripped before the response reaches the browser,
 * so `Cache-Control` keeps Vercel's default (`public, max-age=0, must-revalidate`) and browsers
 * never cache these responses.
 *
 * The data only changes when the admin panel or the Raspberry Pi writes, and every write
 * path calls `invalidateWedgieData()` or, for a game update, `invalidateGameData()`, which purge
 * their tag from the CDN as well as from Next's cache. The TTL is therefore a safety net for a missed purge: fresh for a day, like the
 * pages (the "wedgie" profile in next.config.js), then served stale while one background
 * revalidation per region refreshes it.
 */
export const CDN_CACHE_CONTROL =
  "public, max-age=86400, stale-while-revalidate=604800";

export const CDN_CACHE_TAG = `${CACHE_TAGS.WEDGIE_DATA},${CACHE_TAGS.COFFEES}`;

/** The cacheable queries that also read the games or the season's totals (GAME_DATA in cache.ts). */
export const GAME_DATA_PATHS: ReadonlySet<string> = new Set([
  "admin.getGlobal",
  "season.getAll",
  "season.getAllWithStats",
  "season.getAllWithGameCount",
  "season.getSeasonalProgressChartData",
  "wedgie.getStats",
  "wedgie.getNerdStats",
  "wedgie.getNerdExtras",
  "wedgie.getPaceBreakdown",
]);

export interface CdnCacheMetaInput {
  type: "query" | "mutation" | "subscription" | "unknown";
  paths: readonly string[] | undefined;
  errors: readonly unknown[];
  /**
   * tRPC sets this when the response is streamed (`httpBatchStreamLink`, `trpc-accept:
   * application/jsonl`). Headers are then written before any procedure has run, so `errors` is
   * always empty and a failed call would be cached as a 200.
   */
  eagerGeneration: boolean;
}

export function isCdnCacheable({
  type,
  paths,
  errors,
  eagerGeneration,
}: CdnCacheMetaInput): boolean {
  return (
    type === "query" &&
    !eagerGeneration &&
    errors.length === 0 &&
    paths !== undefined &&
    paths.length > 0 &&
    paths.every((path) => CDN_CACHEABLE_PATHS.has(path))
  );
}

/** `responseMeta` for tRPC's fetch adapter. */
export function cdnCacheResponseMeta(input: CdnCacheMetaInput): {
  headers?: Headers;
} {
  if (!isCdnCacheable(input)) return {};
  return {
    headers: new Headers({
      "Vercel-CDN-Cache-Control": CDN_CACHE_CONTROL,
      "Vercel-Cache-Tag": input.paths?.some((path) => GAME_DATA_PATHS.has(path))
        ? `${CDN_CACHE_TAG},${CACHE_TAGS.GAME_DATA}`
        : CDN_CACHE_TAG,
    }),
  };
}
