import { count, eq } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { global, wedgie } from "@wedgietracker/core/schema";
import { CACHE_TAGS } from "~/server/cache";
import { db } from "~/server/db";

/**
 * How many wedgies this season has, for the coffee scoreboard. It is in the footer of nearly every
 * page, so it must not read the stats that change with every game: each page would then be built
 * again after every game update (see invalidateGameData).
 */
export async function getSeasonWedgieCount() {
  "use cache";
  cacheTag(CACHE_TAGS.WEDGIE_DATA);
  cacheLife("wedgie");

  const settings = await db.query.global.findFirst({
    where: eq(global.id, 1),
    with: { currentSeason: true },
  });
  if (!settings) return 0;
  const [result] = await db
    .select({ count: count() })
    .from(wedgie)
    .where(eq(wedgie.seasonName, settings.currentSeason.name));
  return result?.count ?? 0;
}
