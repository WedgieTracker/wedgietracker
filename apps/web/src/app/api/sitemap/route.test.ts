import { expect, test, vi } from "vitest";

vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock("~/server/db", () => ({
  db: {
    query: {
      wedgie: {
        findFirst: () => Promise.resolve({ updatedAt: "2026-12-28T09:11:00Z" }),
      },
    },
  },
}));
vi.mock("~/server/wedgie-meta", () => ({
  getWedgiesForSitemap: () =>
    Promise.resolve([
      { seasonName: "2026/27", number: 31, updatedAt: "2026-12-28T09:11:00Z" },
    ]),
}));
vi.mock("~/config/metadata", () => ({ APP_URL: "https://example.com" }));

const { GET } = await import("./route");

test("lists the pages and each wedgie as valid XML", async () => {
  const res = await GET();
  const xml = await res.text();
  expect(res.headers.get("Content-Type")).toBe("application/xml");
  expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n')).toBe(true);
  expect(xml).toContain(
    "<url>\n<loc>https://example.com/all-wedgies?season=2026-27&amp;wedgie=31</loc>\n<lastmod>2026-12-28T09:11:00.000Z</lastmod>\n<changefreq>monthly</changefreq>\n<priority>0.5</priority>\n</url>",
  );
  expect(xml).toContain("<loc>https://example.com/history</loc>\n<changefreq>");
  expect(xml).not.toMatch(/&(?!amp;)/);
});
