import { afterEach, describe, expect, it, vi } from "vitest";
import { createTRPCClient, httpLink } from "@trpc/client";
import SuperJSON from "superjson";
import { type AppRouter } from "~/server/api/root";
import { fetchReadyMade } from "./ready-made-fetch";

const SITE = "https://site.test";
const client = createTRPCClient<AppRouter>({
  links: [
    httpLink({
      transformer: SuperJSON,
      url: `${SITE}/api/trpc`,
      fetch: fetchReadyMade,
    }),
  ],
});
const answer = (data: unknown, status = 200) =>
  Response.json({ result: { data: SuperJSON.serialize(data) } }, { status });
const mockFetch = (...answers: (() => Response | Promise<Response>)[]) => {
  const mock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
  for (const a of answers) mock.mockImplementationOnce(async () => a());
  vi.stubGlobal("fetch", mock);
  return () => mock.mock.calls.map(([url]) => url.split("?")[0]);
};
afterEach(() => vi.unstubAllGlobals());

describe("fetchReadyMade", () => {
  it("asks for the file only", async () => {
    const asked = mockFetch(
      () => answer([]),
      () => answer([]),
      () => answer({ players: [], teams: [] }),
    );
    await client.wedgie.getAll.query();
    await client.wedgie.getBySeason.query({ season: "2026/27" });
    await client.wedgie.getSeasonStandings.query({
      season: "",
      includeOpponents: false,
    });
    expect(asked()).toEqual([
      `${SITE}/api/data/wedgie.getAll/all`,
      `${SITE}/api/data/wedgie.getBySeason/2026-27`,
      `${SITE}/api/data/wedgie.getSeasonStandings/all-own`,
    ]);
  });

  it.each([
    ["is missing", () => Response.json(null, { status: 404 })],
    ["fails", () => Promise.reject(new TypeError("Failed to fetch"))],
    [
      "isn't JSON",
      () =>
        new Response("<html>", { headers: { "content-type": "text/html" } }),
    ],
  ])("asks tRPC when the file %s", async (_, file) => {
    const season = { currentSeason: "2026/27", previousSeason: null };
    const asked = mockFetch(file, () => answer(season));
    expect(await client.season.getOpening.query()).toEqual(season);
    expect(asked()).toEqual([
      `${SITE}/api/data/season.getOpening/all`,
      `${SITE}/api/trpc/season.getOpening`,
    ]);
  });

  it("doesn't ask twice when the page has moved on", async () => {
    const stop = new AbortController();
    const asked = mockFetch(() => {
      stop.abort();
      throw new DOMException("Aborted", "AbortError");
    });
    await expect(
      client.wedgie.getAll.query(undefined, { signal: stop.signal }),
    ).rejects.toThrow();
    expect(asked()).toHaveLength(1);
  });
});
