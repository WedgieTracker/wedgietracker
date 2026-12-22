// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, it, vi } from "vitest";
import { GAME_DATA_PATHS } from "@wedgietracker/core/utils/gameDataPaths";

vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));
const { cdnCacheResponseMeta, CDN_CACHEABLE_PATHS } =
  await import("./api/cdn-cache");

const dir = path.join(process.cwd(), "src");
const files = readdirSync(dir, { recursive: true, encoding: "utf8" }).filter(
  (f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f),
);
/** Every cached function in the app: its file, its name and its source. */
const cached = files.flatMap((f) =>
  readFileSync(path.join(dir, f), "utf8")
    .split(
      /^(?=(?:export )?(?:default )?(?:async )?function |(?:export )?const )/m,
    )
    .filter((source) => source.includes('"use cache"'))
    .map((source) => ({
      file: f,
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
  "getOpeningSeason",
];

it("everything cached that reads games or totals is cleared by a game update", () => {
  const readers = cached.filter(
    ({ name, source }) =>
      /query\.(global|season|game)\b|(from|Join)\(\s*(global|season|game)\b|\b(games?|currentSeason): (true|\{)/.test(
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

it("GAME_DATA_PATHS lists exactly the cacheable queries whose data has the tag", () => {
  const actual = [...CDN_CACHEABLE_PATHS].filter((p) => {
    const [router, procedure] = p.split(".") as [string, string];
    const file = `server/api/routers/${router}.ts`;
    const source = readFileSync(path.join(dir, file), "utf8");
    // the procedure, up to the next one, and the cached functions it calls
    const body = source
      .slice(source.indexOf("createTRPCRouter({"))
      .split(/^ {2}(?=\w+: \w+Procedure)/m)
      .find((part) => part.startsWith(`${procedure}:`));
    // two routers have a function of the same name, so the router's own comes first
    const called = [...(body ?? "").matchAll(/(\w+)\(/g)].flatMap((m) => {
      const named = cached.filter(({ name }) => name === m[1]);
      return named.find((c) => c.file === file) ?? named[0] ?? [];
    });
    expect(called, `${p} calls no cached function`).not.toEqual([]);
    return called.some((c) => c.source.includes("CACHE_TAGS.GAME_DATA"));
  });
  expect(actual.sort()).toEqual([...GAME_DATA_PATHS].sort());
});
