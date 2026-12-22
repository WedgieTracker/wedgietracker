import { count, eq } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { global, wedgie } from "@wedgietracker/core/schema";
import { CACHE_TAGS } from "~/server/cache";
import { db } from "~/server/db";

/** The newest earlier season with wedgies, when the current one has none yet. */
export function pickPreviousSeason(
  current: string,
  seasons: { name: string; wedgies: number }[],
): string | null {
  const played = seasons.filter((s) => s.wedgies > 0).map((s) => s.name);
  if (played.includes(current)) return null;
  // Names sort by year ("2025/26"); GEMS is a collection, not a season
  const earlier = played.filter((name) => name !== "GEMS" && name < current);
  return earlier.sort().at(-1) ?? null;
}

/**
 * The season All Wedgies and Standings open on: the current one, or `previousSeason` while the
 * current one has no wedgies. Only new or edited wedgies change it, so it must not read the stats
 * that change with every game: the wedgie lists are fetched in the same request (see
 * GAME_DATA_PATHS). A new season set straight in the database shows within a day, or at once after
 * saving the global settings in the admin panel.
 */
export async function getOpeningSeason() {
  "use cache";
  cacheTag(CACHE_TAGS.WEDGIE_DATA);
  cacheLife("wedgie");

  const settings = await db.query.global.findFirst({
    where: eq(global.id, 1),
    with: { currentSeason: true },
  });
  if (!settings) throw new Error("Global settings not found");

  const seasons = await db
    .select({ name: wedgie.seasonName, wedgies: count() })
    .from(wedgie)
    .groupBy(wedgie.seasonName);
  const currentSeason = settings.currentSeason.name;
  return {
    currentSeason,
    previousSeason: pickPreviousSeason(currentSeason, seasons),
  };
}
