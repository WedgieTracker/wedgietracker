import { SHOUTOUT_PATTERN } from "@wedgietracker/core/utils/shoutout";
import {
  SEASON_GAMES,
  normalRate,
} from "@wedgietracker/core/utils/paceCalculator";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { eq, desc, ne, and, count, sql, asc, gt, inArray } from "drizzle-orm";
import { cacheTag, cacheLife } from "next/cache";

import {
  createTRPCRouter,
  publicProcedure,
  protectedProcedure,
} from "~/server/api/trpc";

import { db } from "~/server/db";
import {
  wedgie,
  type as typeTable,
  wedgieToType,
  global,
  season,
  game,
} from "@wedgietracker/core/schema";
import { CACHE_TAGS, invalidateWedgieData } from "~/server/cache";
import { findLinkedGame } from "~/server/games";
import {
  wedgieDateForGame,
  wedgieGameProblem,
} from "@wedgietracker/core/utils/game";
import { getNerdExtras } from "~/server/nerd-extras";
import {
  buildTeamStandings,
  maybeUpdateGlobalWedgieCount,
  syncWedgieTypes,
} from "~/server/db-helpers";

const wedgieInput = z.object({
  playerName: z.string(),
  teamName: z.string(),
  teamAgainstName: z.string(),
  number: z.number(),
  seasonName: z.string(),
  // left out, the wedgie takes its game's date
  wedgieDate: z.date().optional(),
  position: z
    .object({
      x: z.number(),
      y: z.number(),
    })
    .nullable(),
  videoUrl: z.object({
    youtube: z.string().optional(),
    hosted: z.string().optional(),
    youtubeNoDunks: z.string().optional(),
    instagram: z.string().optional(),
  }),
  types: z.array(z.string()),
  // the game picked in the form; gameName alone is still taken for older callers
  gameId: z.number().int().nullable().optional(),
  gameName: z.string().optional(),
  shoutouts: z.array(z.string().regex(SHOUTOUT_PATTERN)).default([]),
});

// The row a wedgie saved from the admin gets, checked against its game: game_id and game_name come
// from the game row (neither for a wedgie without a game, as GEMS), the team and opponent must be
// the game's two teams and the date must fall on its day. With no date sent, the game's date is
// used.
async function wedgieRecord(
  database: typeof db,
  {
    types: _types,
    gameId,
    gameName,
    wedgieDate: sent,
    ...fields
  }: z.infer<typeof wedgieInput>,
) {
  const found = await findLinkedGame(database, { gameId, gameName });
  if ("error" in found) {
    throw new TRPCError({ code: "BAD_REQUEST", message: found.error });
  }
  const { game: picked } = found;
  const sentDate = sent?.toISOString();
  if (picked) {
    const problem = wedgieGameProblem(
      { ...fields, wedgieDate: sentDate },
      picked,
    );
    if (problem) throw new TRPCError({ code: "BAD_REQUEST", message: problem });
  }
  const wedgieDate =
    sentDate ?? (picked ? wedgieDateForGame(picked) : null) ?? undefined;
  return {
    ...fields,
    position: fields.position ?? { x: 0, y: 0 },
    gameId: picked?.id ?? null,
    gameName: picked?.name ?? null,
    ...(wedgieDate && { wedgieDate }),
  };
}

// Helper: get wedgies with their types via the join table
async function getWedgiesWithTypes(wedgieRows: { id: number }[]) {
  type TypeInfo = {
    id: number;
    name: string;
    createdAt: string;
    updatedAt: string;
  };
  if (wedgieRows.length === 0) return new Map<number, TypeInfo[]>();
  const wedgieIds = wedgieRows.map((w) => w.id);

  const joinRows = await db
    .select({
      wedgieId: wedgieToType.wedgieId,
      typeId: typeTable.id,
      typeName: typeTable.name,
      typeCreatedAt: typeTable.createdAt,
      typeUpdatedAt: typeTable.updatedAt,
    })
    .from(wedgieToType)
    .innerJoin(typeTable, eq(wedgieToType.typeId, typeTable.id))
    .where(inArray(wedgieToType.wedgieId, wedgieIds));

  const typesByWedgie = new Map<number, TypeInfo[]>();
  for (const row of joinRows) {
    const types = typesByWedgie.get(row.wedgieId) ?? [];
    types.push({
      id: row.typeId,
      name: row.typeName,
      createdAt: row.typeCreatedAt,
      updatedAt: row.typeUpdatedAt,
    });
    typesByWedgie.set(row.wedgieId, types);
  }
  return typesByWedgie;
}

// --- Cached query functions ---

async function getCachedAll() {
  "use cache";
  cacheTag(CACHE_TAGS.WEDGIE_DATA);
  cacheLife("wedgie");

  const wedgies = await db
    .select()
    .from(wedgie)
    .orderBy(desc(wedgie.createdAt));
  const typesMap = await getWedgiesWithTypes(wedgies);
  return wedgies.map((w) => ({ ...w, types: typesMap.get(w.id) ?? [] }));
}

async function getCachedBySeason(seasonName: string) {
  "use cache";
  cacheTag(CACHE_TAGS.WEDGIE_DATA);
  cacheLife("wedgie");

  const wedgies = await db
    .select()
    .from(wedgie)
    .where(eq(wedgie.seasonName, seasonName))
    .orderBy(desc(wedgie.number));
  const typesMap = await getWedgiesWithTypes(wedgies);
  return wedgies.map((w) => ({ ...w, types: typesMap.get(w.id) ?? [] }));
}

async function getCachedLatest() {
  "use cache";
  cacheTag(CACHE_TAGS.WEDGIE_DATA);
  cacheLife("wedgie");

  return db.query.wedgie.findFirst({
    orderBy: desc(wedgie.createdAt),
  });
}

async function getCachedLatestWedgies() {
  "use cache";
  cacheTag(CACHE_TAGS.WEDGIE_DATA);
  cacheLife("wedgie");

  // Games that tip at the same time give their wedgies the same date; the number breaks the tie
  const wedgies = await db
    .select()
    .from(wedgie)
    .orderBy(desc(wedgie.wedgieDate), desc(wedgie.number))
    .limit(13);
  const typesMap = await getWedgiesWithTypes(wedgies);
  return wedgies.map((w) => ({ ...w, types: typesMap.get(w.id) ?? [] }));
}

async function getCachedStats() {
  "use cache";
  cacheTag(CACHE_TAGS.WEDGIE_DATA, CACHE_TAGS.GAME_DATA);
  cacheLife("wedgie");

  const globalSettings = await db.query.global.findFirst({
    where: eq(global.id, 1),
    with: { currentSeason: true },
  });

  if (!globalSettings) {
    throw new Error("No global settings found");
  }

  const [lastWedgie, [wedgieCountResult], previousSeasonCounts] =
    await Promise.all([
      db.query.wedgie.findFirst({
        orderBy: [desc(wedgie.wedgieDate), desc(wedgie.number)],
        columns: { wedgieDate: true },
      }),
      db
        .select({ count: count() })
        .from(wedgie)
        .where(eq(wedgie.seasonName, globalSettings.currentSeason.name)),
      db
        .select({ season: wedgie.seasonName, count: count() })
        .from(wedgie)
        .where(
          and(
            ne(wedgie.seasonName, globalSettings.currentSeason.name),
            ne(wedgie.seasonName, "GEMS"),
          ),
        )
        .groupBy(wedgie.seasonName),
    ]);
  const currentSeasonWedgies = wedgieCountResult?.count ?? 0;
  // The best season so far; on a tie the latest season holds the record.
  const recordSeason = previousSeasonCounts.reduce<
    (typeof previousSeasonCounts)[number] | null
  >(
    (best, s) =>
      !best ||
      s.count > best.count ||
      (s.count === best.count && (s.season ?? "") > (best.season ?? ""))
        ? s
        : best,
    null,
  );
  const previousRecord = recordSeason?.count ?? 0;

  let dateNow: Date | null = null;
  if (currentSeasonWedgies < globalSettings.currentTotalWedgies) {
    dateNow = new Date();
  }

  return {
    totalWedgies: globalSettings.currentTotalWedgies ?? 0,
    currentPace: globalSettings.pace ?? 0,
    simplePace: globalSettings.simplePace ?? 0,
    mathPace: globalSettings.mathPace ?? 0,
    gamesPlayed: globalSettings.currentTotalGames ?? 0,
    lastWedgie: dateNow ?? lastWedgie?.wedgieDate ?? null,
    liveGames: globalSettings.liveGames ?? false,
    currentSeasonWedgies: currentSeasonWedgies,
    previousRecord,
    previousRecordSeason: recordSeason?.season ?? null,
  };
}

async function getCachedTopStandings() {
  "use cache";
  cacheTag(CACHE_TAGS.WEDGIE_DATA);
  cacheLife("wedgie");

  const currentSeasonGlobal = await db.query.global.findFirst({
    where: eq(global.id, 1),
    with: { currentSeason: true },
  });

  const currentSeason = currentSeasonGlobal?.currentSeason.name;

  const [topPlayers, wedgies] = await Promise.all([
    db
      .select({ playerName: wedgie.playerName, count: count() })
      .from(wedgie)
      .where(eq(wedgie.seasonName, currentSeason!))
      .groupBy(wedgie.playerName)
      .orderBy(desc(count()), asc(wedgie.playerName))
      .limit(5),
    db
      .select({
        teamName: wedgie.teamName,
        teamAgainstName: wedgie.teamAgainstName,
      })
      .from(wedgie)
      .where(eq(wedgie.seasonName, currentSeason!)),
  ]);

  return {
    players: topPlayers.map((p) => ({
      name: p.playerName,
      count: p.count,
    })),
    teams: buildTeamStandings(wedgies, { limit: 5 }),
    hasWedgiesThisSeason: wedgies.length > 0,
  };
}

async function getCachedSeasonStandings(
  seasonFilter: string,
  includeOpponents: boolean,
) {
  "use cache";
  cacheTag(CACHE_TAGS.WEDGIE_DATA);
  cacheLife("wedgie");

  const whereClause = seasonFilter
    ? eq(wedgie.seasonName, seasonFilter)
    : undefined;

  const [topPlayers, wedgies] = await Promise.all([
    db
      .select({ playerName: wedgie.playerName, count: count() })
      .from(wedgie)
      .where(whereClause)
      .groupBy(wedgie.playerName)
      .orderBy(desc(count()), asc(wedgie.playerName)),
    db
      .select({
        teamName: wedgie.teamName,
        teamAgainstName: wedgie.teamAgainstName,
      })
      .from(wedgie)
      .where(whereClause),
  ]);

  return {
    players: topPlayers.flatMap((p) =>
      p.playerName ? [{ name: p.playerName, count: p.count }] : [],
    ),
    teams: buildTeamStandings(wedgies, { includeOpponents }),
  };
}

async function getCachedNerdStats() {
  "use cache";
  cacheTag(CACHE_TAGS.WEDGIE_DATA, CACHE_TAGS.GAME_DATA);
  cacheLife("wedgie");

  const globalRow = await db.query.global.findFirst({
    where: eq(global.id, 1),
    with: { currentSeason: true },
  });

  const currentSeason = globalRow?.currentSeason.name;

  const allPlayers = await db
    .select({ playerName: wedgie.playerName, count: count() })
    .from(wedgie)
    .where(eq(wedgie.seasonName, currentSeason!))
    .groupBy(wedgie.playerName);

  const maxWedgies = Math.max(...allPlayers.map((p) => p.count));
  const topPlayers = allPlayers.filter((p) => p.count === maxWedgies);

  const wedgies = await db
    .select({
      teamName: wedgie.teamName,
      teamAgainstName: wedgie.teamAgainstName,
    })
    .from(wedgie)
    .where(eq(wedgie.seasonName, currentSeason!));

  const topTeams = buildTeamStandings(wedgies);

  const [wedgiesThisSeasonResult] = await db
    .select({ count: count() })
    .from(wedgie)
    .where(eq(wedgie.seasonName, currentSeason!));
  const wedgiesThisSeason = wedgiesThisSeasonResult?.count ?? 0;

  const fgaPerWedgie = globalRow
    ? globalRow.currentTotalFGA / wedgiesThisSeason
    : 0;

  const lastWedgie = await db.query.wedgie.findFirst({
    orderBy: [desc(wedgie.wedgieDate), desc(wedgie.number)],
    columns: { wedgieDate: true, playerName: true },
  });

  const gamesSinceLastWedgie = lastWedgie
    ? await db
        .select({ count: count() })
        .from(game)
        .where(
          and(gt(game.createdAt, lastWedgie.wedgieDate), eq(game.live, false)),
        )
        .then((r) => r[0]?.count ?? 0)
    : 0;

  const currentSeasonWedgies = wedgies.length;

  const hideGamesSinceLastWedgie =
    currentSeasonWedgies < (globalRow?.currentTotalWedgies ?? 0);

  // Counted by the database, instead of reading every past wedgie in full.
  const seasons = await db
    .select({
      name: season.name,
      totalGames: season.totalGames,
      wedgies: count(wedgie.id),
    })
    .from(season)
    .leftJoin(wedgie, eq(wedgie.seasonName, season.name))
    .where(and(ne(season.name, "GEMS"), ne(season.name, currentSeason!)))
    .groupBy(season.id)
    // oldest first: recent seasons count more in the normal rate
    .orderBy(asc(season.name));

  const seasonRates = seasons.flatMap((s) => {
    const rate = s.totalGames > 0 ? s.wedgies / s.totalGames : 0;
    return rate > 0 ? [{ wedgies: s.wedgies, games: s.totalGames, rate }] : [];
  });

  // A normal season as the pace counts it (server/pace.ts): each season's rate
  // per game played, recent seasons counting more, over a full schedule.
  const averageSeasonRate = Math.round(
    normalRate(seasonRates.map((s) => s.rate)) * SEASON_GAMES,
  );

  const totalSeasonsOverall = seasons.length;
  const totalWedgiesOverall = seasons.reduce((acc, s) => acc + s.wedgies, 0);
  const totalGamesOverall = seasons.reduce((acc, s) => acc + s.totalGames, 0);
  const globalGames = globalRow?.currentTotalGames ?? 0;

  const previousRecord =
    seasons.length > 0 ? Math.max(...seasons.map((s) => s.wedgies)) : 0;

  return {
    currentSeason: currentSeason ?? "2026/27",
    wedgiesThisSeason:
      currentSeasonWedgies > (globalRow?.currentTotalWedgies ?? 0)
        ? currentSeasonWedgies
        : (globalRow?.currentTotalWedgies ?? 0),
    fgaPerWedgie,
    pace: globalRow?.pace ?? 0,
    averageLastTenSeasons: averageSeasonRate,
    averageSeasonsCount: seasonRates.length,
    ...(hideGamesSinceLastWedgie ? {} : { gamesSinceLastWedgie }),
    lastWedgiePlayer: lastWedgie?.playerName ?? null,
    statsPerWedgie: {
      fga: globalRow
        ? Math.round(globalRow.currentTotalFGA / wedgiesThisSeason)
        : 0,
      possessions: globalRow
        ? Math.round(globalRow.currentTotalPoss / wedgiesThisSeason)
        : 0,
      games: globalRow
        ? Math.round(globalRow.currentTotalGames / wedgiesThisSeason)
        : 0,
      minutes: globalRow
        ? Math.round(globalRow.currentTotalMinutes / wedgiesThisSeason)
        : 0,
    },
    leaders: {
      teams: topTeams.map((t) => ({
        name: t.name,
        wedgies: t.count,
      })),
      players: topPlayers.map((p) => ({
        name: p.playerName,
        count: p.count,
      })),
    },
    totalWedgiesOverall: totalWedgiesOverall + wedgiesThisSeason,
    totalGamesOverall: totalGamesOverall + globalGames,
    totalSeasonsOverall: totalSeasonsOverall + 1,
    oldSeasonsAverage: averageSeasonRate,
    previousRecord,
  };
}

/**
 * What the pace is built from, for /stats-for-nerds/pace: every completed
 * season's wedgies and games (the same seasons calculatePace averages), and
 * where the current season stands.
 */
async function getCachedPaceBreakdown() {
  "use cache";
  cacheTag(CACHE_TAGS.WEDGIE_DATA, CACHE_TAGS.GAME_DATA);
  cacheLife("wedgie");

  const globalRow = await db.query.global.findFirst({
    where: eq(global.id, 1),
    with: { currentSeason: true },
  });
  const seasons = await db.query.season.findMany({
    where: ne(season.name, "GEMS"),
    with: { wedgies: { columns: { id: true } } },
    orderBy: asc(season.name),
  });

  const completed = seasons
    .filter((s) => s.totalGames > 0 && s.id !== globalRow?.currentSeasonId)
    .map((s) => ({
      name: s.name,
      wedgies: s.wedgies.length,
      games: s.totalGames,
    }));
  const currentSeason = globalRow?.currentSeason.name ?? "2026/27";
  const [current] = await db
    .select({ count: count() })
    .from(wedgie)
    .where(eq(wedgie.seasonName, currentSeason));

  return {
    seasons: completed,
    currentSeason,
    wedgiesThisSeason: Math.max(
      current?.count ?? 0,
      globalRow?.currentTotalWedgies ?? 0,
    ),
    gamesPlayed: globalRow?.currentTotalGames ?? 0,
    pace: globalRow?.pace ?? 0,
  };
}

async function getCachedByPlayer(playerName: string) {
  "use cache";
  cacheTag(CACHE_TAGS.WEDGIE_DATA);
  cacheLife("wedgie");

  return db.select().from(wedgie).where(eq(wedgie.playerName, playerName));
}

async function getCachedByType(typeName: string) {
  "use cache";
  cacheTag(CACHE_TAGS.WEDGIE_DATA);
  cacheLife("wedgie");

  const rows = await db
    .select({ wedgieId: wedgieToType.wedgieId })
    .from(wedgieToType)
    .innerJoin(typeTable, eq(wedgieToType.typeId, typeTable.id))
    .where(eq(typeTable.name, typeName));

  if (rows.length === 0) return [];

  const wedgieIds = rows.map((r) => r.wedgieId);
  return db.select().from(wedgie).where(inArray(wedgie.id, wedgieIds));
}

async function getCachedHostedWedgies() {
  "use cache";
  cacheTag(CACHE_TAGS.WEDGIE_DATA);
  cacheLife("wedgie");

  return db
    .select({
      id: wedgie.id,
      playerName: wedgie.playerName,
      teamName: wedgie.teamName,
      teamAgainstName: wedgie.teamAgainstName,
      number: wedgie.number,
      seasonName: wedgie.seasonName,
      videoUrl: wedgie.videoUrl,
    })
    .from(wedgie)
    .where(
      sql`nullif(json_extract(${wedgie.videoUrl}, '$.hosted'), '') IS NOT NULL`,
    )
    .orderBy(desc(wedgie.wedgieDate), desc(wedgie.number));
}

async function getCachedTotalWedgies() {
  "use cache";
  cacheTag(CACHE_TAGS.WEDGIE_DATA);
  cacheLife("wedgie");

  const [result] = await db
    .select({ count: count() })
    .from(wedgie)
    .where(ne(wedgie.seasonName, "GEMS"));
  return result?.count ?? 0;
}

export const wedgieRouter = createTRPCRouter({
  hello: publicProcedure
    .input(z.object({ text: z.string() }))
    .query(({ input }) => {
      return {
        greeting: `Hello ${input.text}`,
      };
    }),

  getAll: publicProcedure.query(() => getCachedAll()),

  getBySeason: publicProcedure
    .input(z.object({ season: z.string().min(1) }))
    .query(({ input }) => getCachedBySeason(input.season)),

  getByPlayer: publicProcedure
    .input(z.object({ player: z.string().min(1) }))
    .query(({ input }) => getCachedByPlayer(input.player)),

  getByType: publicProcedure
    .input(z.object({ type: z.string().min(1) }))
    .query(({ input }) => getCachedByType(input.type)),

  getLatest: publicProcedure.query(() => getCachedLatest()),

  create: protectedProcedure
    .input(wedgieInput)
    .mutation(async ({ ctx, input }) => {
      const typeNames = input.types;
      const record = await wedgieRecord(ctx.db, input);

      const [created] = await ctx.db.insert(wedgie).values(record).returning();

      if (created) {
        await syncWedgieTypes(ctx.db, created.id, typeNames);
      }

      await maybeUpdateGlobalWedgieCount(ctx.db, input.seasonName);

      invalidateWedgieData([record]);

      return created;
    }),

  getLatestWedgies: publicProcedure.query(() => getCachedLatestWedgies()),

  getStats: publicProcedure.query(() => getCachedStats()),

  getHostedWedgies: publicProcedure.query(() => getCachedHostedWedgies()),

  getTopStandings: publicProcedure.query(() => getCachedTopStandings()),

  getSeasonStandings: publicProcedure
    .input(
      z.object({
        season: z.string(),
        includeOpponents: z.boolean().default(true),
      }),
    )
    .query(({ input }) =>
      getCachedSeasonStandings(input.season, input.includeOpponents),
    ),

  getNerdStats: publicProcedure.query(() => getCachedNerdStats()),
  getNerdExtras: publicProcedure.query(() => getNerdExtras()),

  getPaceBreakdown: publicProcedure.query(() => getCachedPaceBreakdown()),

  getById: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const w = await ctx.db.query.wedgie.findFirst({
        where: eq(wedgie.id, Number(input.id)),
        // the game through game_id, so the form shows it by its teams and day
        with: {
          game: {
            columns: {
              id: true,
              name: true,
              homeTeam: true,
              awayTeam: true,
              gameDate: true,
            },
          },
        },
      });
      if (!w) return null;

      const typesMap = await getWedgiesWithTypes([w]);
      return { ...w, types: typesMap.get(w.id) ?? [] };
    }),

  update: protectedProcedure
    .input(
      z.object({
        id: z.number(),
        data: wedgieInput,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const typeNames = input.data.types;
      const record = await wedgieRecord(ctx.db, input.data);
      const before = await ctx.db.query.wedgie.findFirst({
        where: eq(wedgie.id, input.id),
        columns: { seasonName: true, number: true },
      });

      const [updated] = await ctx.db
        .update(wedgie)
        .set(record)
        .where(eq(wedgie.id, input.id))
        .returning();

      if (updated) {
        await syncWedgieTypes(ctx.db, updated.id, typeNames);
      }

      await maybeUpdateGlobalWedgieCount(ctx.db, input.data.seasonName);

      // Its old address too, in case its season or number changed
      invalidateWedgieData(before ? [before, record] : undefined);

      return updated;
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const [result] = await ctx.db
        .delete(wedgie)
        .where(eq(wedgie.id, Number(input.id)))
        .returning();
      invalidateWedgieData(result && [result]);
      return result;
    }),

  getTotalWedgies: publicProcedure.query(() => getCachedTotalWedgies()),
});
