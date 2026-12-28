import { cacheLife, cacheTag } from "next/cache";
import { desc } from "drizzle-orm";
import { wedgie } from "@wedgietracker/core/schema";
import { db } from "~/server/db";
import { CACHE_TAGS } from "~/server/cache";
import { APP_URL } from "~/config/metadata";
import { getWedgiesForSitemap } from "~/server/wedgie-meta";
import { buildAllWedgiesQuery } from "@wedgietracker/core/utils/allWedgiesUrl";

type Frequency = "daily" | "weekly" | "monthly";

// The public pages. Left out: /privacy (noindex), /blog and /store (they redirect), the
// thank-you pages, /admin and the API. Then every wedgie's own link, which has its own title,
// description and canonical address (see app/all-wedgies/page.tsx).
const PAGES: {
  path: string;
  changeFrequency: Frequency;
  priority: number;
  /** Changes with every new wedgie */
  live: boolean;
}[] = [
  { path: "", changeFrequency: "daily", priority: 1, live: true },
  { path: "/all-wedgies", changeFrequency: "daily", priority: 0.9, live: true },
  { path: "/standings", changeFrequency: "daily", priority: 0.8, live: true },
  {
    path: "/stats-for-nerds",
    changeFrequency: "daily",
    priority: 0.7,
    live: true,
  },
  {
    path: "/stats-for-nerds/pace",
    changeFrequency: "weekly",
    priority: 0.6,
    live: true,
  },
  {
    path: "/seasons-history",
    changeFrequency: "weekly",
    priority: 0.6,
    live: true,
  },
  { path: "/history", changeFrequency: "monthly", priority: 0.4, live: false },
  { path: "/support", changeFrequency: "monthly", priority: 0.3, live: false },
  {
    path: "/support-us",
    changeFrequency: "monthly",
    priority: 0.3,
    live: false,
  },
];

/** When the wedgie data last changed, so the live pages carry a real lastModified. */
async function lastWedgieChange() {
  "use cache";
  cacheTag(CACHE_TAGS.WEDGIE_DATA);
  cacheLife("wedgie");

  const latest = await db.query.wedgie.findFirst({
    orderBy: desc(wedgie.updatedAt),
    columns: { updatedAt: true },
  });
  return latest?.updatedAt ? new Date(latest.updatedAt) : undefined;
}

const entry = (
  url: string,
  lastModified: Date | undefined,
  changeFrequency: Frequency,
  priority: number,
) =>
  [
    "<url>",
    // A bare & breaks the XML (Search Console: parsing error)
    `<loc>${url.replaceAll("&", "&amp;")}</loc>`,
    ...(lastModified
      ? [`<lastmod>${lastModified.toISOString()}</lastmod>`]
      : []),
    `<changefreq>${changeFrequency}</changefreq>`,
    `<priority>${priority}</priority>`,
    "</url>",
  ].join("\n");

/**
 * The sitemap, served at /sitemap.xml by a rewrite in next.config.js. Not app/sitemap.ts: on
 * Vercel, Next stores anything with that name as a fixed file, so a new wedgie only got in with the
 * next deploy (nextjs/adapter-vercel#150). Under this name it is refreshed with the wedgie data.
 */
export async function GET() {
  const [changed, wedgies] = await Promise.all([
    lastWedgieChange(),
    getWedgiesForSitemap(),
  ]);
  const urls = [
    ...PAGES.map((p) =>
      entry(
        `${APP_URL}${p.path}`,
        p.live ? changed : undefined,
        p.changeFrequency,
        p.priority,
      ),
    ),
    ...wedgies.map((w) =>
      entry(
        `${APP_URL}/all-wedgies?${buildAllWedgiesQuery({
          season: w.seasonName,
          wedgie: w.number,
        })}`,
        new Date(w.updatedAt),
        "monthly",
        0.5,
      ),
    ),
  ];
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    "</urlset>",
    "",
  ].join("\n");
  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml",
      "Cache-Control": "public, max-age=0, must-revalidate",
    },
  });
}
