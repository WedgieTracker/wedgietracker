import { and, eq, ne } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { wedgie } from "@wedgietracker/core/schema";
import { db } from "~/server/db";
import { CACHE_TAGS, wedgiePageTag } from "~/server/cache";

/**
 * One wedgie, with what its page title and description need. It is all its page reads on the
 * server, so it carries that page's own tag and not WEDGIE_DATA, and lasts a month instead of a
 * day: crawlers open each page every week or so, and a daily limit made nearly every visit build
 * it again. An edit made straight in the database can take that long to reach a page's title.
 */
export async function getWedgieForMeta(seasonName: string, number: number) {
  "use cache";
  cacheTag(CACHE_TAGS.WEDGIE_PAGES, wedgiePageTag({ seasonName, number }));
  cacheLife("max");

  return (
    (await db.query.wedgie.findFirst({
      where: and(eq(wedgie.seasonName, seasonName), eq(wedgie.number, number)),
      columns: {
        number: true,
        seasonName: true,
        playerName: true,
        teamName: true,
        teamAgainstName: true,
        wedgieDate: true,
        videoUrl: true,
      },
      with: { wedgieToTypes: { with: { type: { columns: { name: true } } } } },
    })) ?? null
  );
}

/** Every wedgie's address and last change, for the sitemap (GEMS left out). */
export async function getWedgiesForSitemap() {
  "use cache";
  cacheTag(CACHE_TAGS.WEDGIE_DATA);
  cacheLife("wedgie");

  return db
    .select({
      seasonName: wedgie.seasonName,
      number: wedgie.number,
      updatedAt: wedgie.updatedAt,
    })
    .from(wedgie)
    .where(ne(wedgie.seasonName, "GEMS"));
}
