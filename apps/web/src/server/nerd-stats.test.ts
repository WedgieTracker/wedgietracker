// @vitest-environment node
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "@wedgietracker/core/schema";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// A real SQLite file: the numbers come from the queries themselves.
const dbDir = mkdtempSync(path.join(tmpdir(), "wt-nerds-"));
const client = createClient({ url: `file:${dbDir}/test.db` });
const testDb = drizzle(client, { schema });

vi.mock("next/cache", () => ({
  cacheTag: vi.fn(),
  cacheLife: vi.fn(),
  revalidateTag: vi.fn(),
}));
vi.mock("~/server/auth", () => ({ auth: vi.fn() }));
vi.mock("~/server/db", () => ({ db: testDb }));

const { getNerdExtras } = await import("./nerd-extras");
const { wedgieRouter } = await import("./api/routers/wedgie");
const caller = wedgieRouter.createCaller({
  db: testDb,
  getSession: () => Promise.resolve(null),
});

/** Games in the order played: a letter is one with that player's wedgies, "." one without. */
const PLAYED = [".", "A", ".", ".", "BC", ".", ".", ".", "D", "E", "."];

beforeAll(async () => {
  await client.batch(
    [
      `CREATE TABLE season (id integer PRIMARY KEY, name text, created_at text DEFAULT '', updated_at text DEFAULT '', total_games integer, coffees integer DEFAULT 0)`,
      `CREATE TABLE global (id integer PRIMARY KEY, created_at text DEFAULT '', updated_at text DEFAULT '', current_season_id integer, current_total_wedgies integer, current_total_games integer, current_total_minutes integer, current_total_poss integer, current_total_fga integer, live_games integer DEFAULT 0, simple_pace integer, math_pace integer, pace integer)`,
      `CREATE TABLE game (id integer PRIMARY KEY, name text, home_team text, away_team text, game_date text, tip_at text, created_at text, updated_at text DEFAULT '', season_name text, live integer DEFAULT 0, id_source text DEFAULT 'nba')`,
      `CREATE TABLE wedgie (id integer PRIMARY KEY, video_url text DEFAULT '{}', position text DEFAULT '{"x":50,"y":80}', wedgie_date text, created_at text DEFAULT '', updated_at text DEFAULT '', number integer, team_name text DEFAULT 'BOS', team_against_name text DEFAULT 'LAL', player_name text, season_name text, game_id integer, game_name text, period integer, game_clock text, team_score integer, opponent_score integer, shoutouts text DEFAULT '[]', nodunks_tweet text)`,
      `CREATE TABLE type (id integer PRIMARY KEY, name text, created_at text DEFAULT '', updated_at text DEFAULT '')`,
      `CREATE TABLE wedgie_to_type (wedgie_id integer, type_id integer)`,
      `INSERT INTO season (id, name, total_games) VALUES (1, '2023/24', 100), (2, '2024/25', 100), (3, '2025/26', 50), (4, '2026/27', 11), (5, 'GEMS', 0)`,
      `INSERT INTO global (id, current_season_id, current_total_wedgies, current_total_games, current_total_minutes, current_total_poss, current_total_fga, simple_pace, math_pace, pace) VALUES (1, 4, 5, 11, 528, 2200, 1900, 70, 70, 70)`,
      // past seasons: 3, 1 and no wedgies, and one GEM that never counts
      `INSERT INTO wedgie (number, player_name, season_name, wedgie_date) VALUES
        (1, 'P', '2023/24', '2024-01-01'), (2, 'P', '2023/24', '2024-01-02'), (3, 'Q', '2023/24', '2024-01-03'),
        (1, 'P', '2024/25', '2025-01-01'), (1, 'G', 'GEMS', '2001-01-01')`,
    ],
    "write",
  );
  // Inserted last game first, so the ids run against the order played, and two
  // to a day, so the name settles which came first.
  let number = 0;
  for (const [i, players] of [...PLAYED.entries()].reverse()) {
    const day = `2026-11-${String(1 + Math.floor(i / 2)).padStart(2, "0")}`;
    const id = 100 - i;
    await client.execute({
      sql: "INSERT INTO game (id, name, home_team, away_team, game_date, created_at, season_name) VALUES (?, ?, 'BOS', 'LAL', ?, ?, '2026/27')",
      args: [id, `G${String(i).padStart(2, "0")}`, day, `${day}T00:00:00Z`],
    });
    for (const player of players === "." ? "" : players) {
      await client.execute({
        sql: "INSERT INTO wedgie (number, player_name, season_name, wedgie_date, game_id) VALUES (?, ?, '2026/27', ?, ?)",
        args: [++number, player, day, id],
      });
    }
  }
});

afterAll(() => {
  client.close();
  rmSync(dbDir, { recursive: true, force: true });
});

describe("getNerdExtras", () => {
  it("counts the longest run of games between two with a wedgie", async () => {
    const { records } = await getNerdExtras();
    // not the game before the first wedgie, nor the one after the last
    expect(records.drought).toEqual({
      games: 3,
      fromPlayer: "C",
      fromDate: "2026-11-03",
      toPlayer: "D",
      toDate: "2026-11-05",
    });
    expect(records.mostInGame).toEqual({
      count: 2,
      game: "LAL @ BOS",
      date: "2026-11-03",
    });
    expect(records.multiGames).toBe(1);
  });
});

describe("getNerdStats", () => {
  it("counts past seasons' wedgies, a season without any included", async () => {
    const stats = await caller.getNerdStats();
    expect(stats.previousRecord).toBe(3);
    expect(stats.totalWedgiesOverall).toBe(4 + 5);
    expect(stats.totalGamesOverall).toBe(250 + 11);
    expect(stats.totalSeasonsOverall).toBe(4);
    // the season without a wedgie is not part of the average
    expect(stats.averageSeasonsCount).toBe(2);
  });
});
