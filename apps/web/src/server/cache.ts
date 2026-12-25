import { revalidateTag } from "next/cache";

import { tellButler } from "~/server/services/butler";

export const CACHE_TAGS = {
  /** Everything that reads wedgies, players, teams, seasons or games. */
  WEDGIE_DATA: "wedgie-data",
  /** Added to WEDGIE_DATA on what also reads the games or the season's running totals. */
  GAME_DATA: "game-data",
  /** On every per-wedgie page, beside the wedgie's own tag (see wedgiePageTag). */
  WEDGIE_PAGES: "wedgie-pages",
  BLOG_DATA: "blog-data",
  COFFEES: "coffees",
} as const;

export interface WedgieKey {
  seasonName: string;
  number: number;
}

/** The tag of one wedgie's page. Its season and number are its address. */
export const wedgiePageTag = ({ seasonName, number }: WedgieKey) =>
  `wedgie-page:${seasonName}:${number}`;

// Wedgie data is cached for a day (the "wedgie" profile in next.config.js), not an hour: every write refreshes it through
// invalidateWedgieData (new wedgies, admin edits) or invalidateGameData (the Pi's NBA scraper, which
// posts only when the game numbers change), so the daily refresh is only a safety net for edits made
// straight in the database. An hourly one rebuilt every visited page 24 times a day for nothing.
//
// The per-wedgie pages (there are about 1,000) only show their own wedgie, so a caller that knows
// which wedgies changed names them, and only those pages are built again. When a wedgie moves to
// another season or number, name both addresses. With nothing named, every page is cleared.
export function invalidateWedgieData(changed?: WedgieKey[]) {
  // expire: 0 forces the next request to refetch instead of serving stale via
  // SWR — needed for read-your-own-writes on the live wedgie counter.
  //
  // On Vercel a tag purge also covers the CDN, so this deletes the edge copies
  // of the public tRPC responses that carry `Vercel-Cache-Tag: wedgie-data`
  // (see ~/server/api/cdn-cache.ts). Every write path must call this,
  // or invalidateGameData below when only the games or the totals changed.
  revalidateTag(CACHE_TAGS.WEDGIE_DATA, { expire: 0 });
  const pages = changed?.map(wedgiePageTag) ?? [CACHE_TAGS.WEDGIE_PAGES];
  for (const tag of new Set(pages)) revalidateTag(tag, { expire: 0 });
  // Butler reads the night's recap again when a wedgie changes, instead of asking all night.
  tellButler("wedgies");
}

/**
 * After a coffee is counted or its leaderboard details change. Next refuses this while a page is
 * being drawn, so a page passes it to `after()` instead.
 */
export function invalidateCoffees() {
  revalidateTag(CACHE_TAGS.COFFEES, { expire: 0 });
}

/**
 * After a tracker update that only moved the games and the season's totals (games, minutes, FGA,
 * possessions, pace, live or not). It comes about ten times a night, and clearing everything made
 * every one of the 860 or so wedgie pages be built again on its next visit, for numbers they don't
 * show. Anything cached that reads `game` or the totals in `global` or `season` needs the
 * GAME_DATA tag, and its tRPC path belongs in GAME_DATA_PATHS (in packages/core).
 */
export function invalidateGameData() {
  revalidateTag(CACHE_TAGS.GAME_DATA, { expire: 0 });
}
