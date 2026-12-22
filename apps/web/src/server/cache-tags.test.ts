// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));
const { cdnCacheResponseMeta, GAME_DATA_PATHS } =
  await import("./api/cdn-cache");

const dir = path.join(process.cwd(), "src/server");
const files = readdirSync(dir, { recursive: true, encoding: "utf8" }).filter(
  (f) => f.endsWith(".ts") && !f.endsWith(".test.ts"),
);
/** Every cached function on the server: its name and its source. */
const cached = files.flatMap((f) =>
  readFileSync(path.join(dir, f), "utf8")
    .split(/^(?=(?:export )?(?:async )?function |export const )/m)
    .filter((source) => source.includes('"use cache"'))
    .map((source) => ({
      name: /function (\w+)/.exec(source)?.[1] ?? f,
      source,
    })),
);

// These read those rows only for the season's name or its coffees, which a game update never changes
const NOT_GAME_DATA = [
  "getCachedTopStandings",
  "getSeasonCoffees",
  "getCoffeeBoard",
  "getSeasonWedgieCount",
];

it("everything cached that reads games or totals is cleared by a game update", () => {
  const readers = cached.filter(
    ({ name, source }) =>
      /query\.(global|season|game)\b|from\((global|season|game)\)/.test(
        source,
      ) && !NOT_GAME_DATA.includes(name),
  );
  expect(readers.length).toBeGreaterThan(7);
  const untagged = readers
    .filter(({ source }) => !source.includes("CACHE_TAGS.GAME_DATA"))
    .map(({ name }) => name);
  expect(untagged).toEqual([]);
});

it("the CDN copies of those queries carry the tag, alone or in a batch", () => {
  const tags = (paths: string[]) =>
    cdnCacheResponseMeta({
      type: "query",
      paths,
      errors: [],
      eagerGeneration: false,
    })
      .headers?.get("Vercel-Cache-Tag")
      ?.split(",");
  for (const p of GAME_DATA_PATHS) expect(tags([p])).toContain("game-data");
  expect(tags(["wedgie.getAll", "admin.getGlobal"])).toContain("game-data");
  expect(tags(["wedgie.getAll"])).toEqual(["wedgie-data", "coffees"]);
});
