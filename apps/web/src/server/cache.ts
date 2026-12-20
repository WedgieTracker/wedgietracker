import { revalidateTag } from "next/cache";

export const CACHE_TAGS = {
  WEDGIE_DATA: "wedgie-data",
  BLOG_DATA: "blog-data",
  COFFEES: "coffees",
} as const;

// Wedgie data is cached for a day (the "wedgie" profile in next.config.js), not an hour: every write refreshes it through
// invalidateWedgieData (new wedgies, admin edits, and the Pi's NBA scraper, which posts only
// when the game numbers change), so the daily refresh is only a safety net for edits made
// straight in the database. An hourly one rebuilt every visited page 24 times a day for nothing.
export function invalidateWedgieData() {
  // expire: 0 forces the next request to refetch instead of serving stale via
  // SWR — needed for read-your-own-writes on the live wedgie counter.
  //
  // On Vercel a tag purge also covers the CDN, so this deletes the edge copies
  // of the public tRPC responses that carry `Vercel-Cache-Tag: wedgie-data`
  // (see ~/server/api/cdn-cache.ts). Every write path must call this.
  revalidateTag(CACHE_TAGS.WEDGIE_DATA, { expire: 0 });
}
