import {
  gameLabel,
  wedgieDateForGame,
  wedgieGameProblem,
} from "@wedgietracker/core/utils/game";
import { SHOUTOUT_PATTERN } from "@wedgietracker/core/utils/shoutout";
import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "~/server/db";
import {
  player,
  team,
  type as typeTable,
  wedgie,
} from "@wedgietracker/core/schema";
import { env } from "~/env";
import { invalidateWedgieData } from "~/server/cache";
import { pickGame } from "~/server/games";
import {
  maybeUpdateGlobalWedgieCount,
  syncWedgieTypes,
} from "~/server/db-helpers";

// Adds a wedgie from a NoDunks tweet once the admin has confirmed the draft on his phone, the
// same record the admin form would save. Same key as /api/external ("x-api-key"). Idempotent on
// season + number: a second POST returns the wedgie already there. PATCH fills in video links
// once the clip is posted, and replaces the shoutouts when more fans turn up after the wedgie was
// added, and corrects a record that went on wrong (player, court position, types, period, clock,
// score), and attaches NoDunks' tweet to a wedgie added before he tweeted it; DELETE undoes a
// wedgie added by mistake. A POST whose team and opponent are not the two teams of the game it
// names (All-Star games aside), or whose date is not that game's day, gets a 400 naming the game.

function authorised(request: Request) {
  const given = Buffer.from(request.headers.get("x-api-key") ?? "");
  const want = Buffer.from(env.WEDGIETRACKER_API_KEY);
  return given.length === want.length && timingSafeEqual(given, want);
}

// `.strict()` so a payload still using the old `cloudinary` name fails loudly instead of losing
// the video.
const videoUrl = z
  .object({
    hosted: z.string().url().optional(),
    youtube: z.string().url().optional(),
    youtubeNoDunks: z.string().optional(),
    instagram: z.string().url().optional(),
  })
  .strict();

const key = z.object({
  seasonName: z.string().regex(/^\d{4}\/\d{2}$/),
  number: z.number().int().positive(),
});

const period = z.number().int().min(1).max(10).nullable();
const gameClock = z
  .string()
  .regex(/^\d{1,2}:\d{2}(\.\d)?$/)
  .nullable();

const createInput = key.extend({
  playerName: z.string().min(2),
  teamName: z.string().min(2),
  teamAgainstName: z.string().min(2),
  gameName: z.string().min(5),
  // left out (as usual), the wedgie takes its game's date; sent, it must fall on the game's day
  wedgieDate: z.string().datetime({ offset: true }).optional(),
  position: z.object({ x: z.number(), y: z.number() }).nullable(),
  types: z.array(z.string()).min(1),
  videoUrl: videoUrl.default({}),
  shoutouts: z.array(z.string().regex(SHOUTOUT_PATTERN)).default([]),
  period: period.default(null),
  gameClock: gameClock.default(null),
  teamScore: z.number().int().nullable().default(null),
  opponentScore: z.number().int().nullable().default(null),
  // only the tweet's id is kept (#172); anything else sent with it is dropped
  noDunksTweet: z.object({ id: z.string() }).nullable().default(null),
  dryRun: z.boolean().default(false),
});

function findWedgie(seasonName: string, number: number) {
  return db.query.wedgie.findFirst({
    where: and(eq(wedgie.seasonName, seasonName), eq(wedgie.number, number)),
  });
}

async function readBody(request: Request) {
  return (await request.json().catch(() => null)) as unknown;
}

export async function POST(request: Request) {
  if (!authorised(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const parsed = createInput.safeParse(await readBody(request));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid wedgie", issues: parsed.error.issues },
      { status: 400 },
    );
  }
  const { dryRun, types, ...data } = parsed.data;

  const existing = await findWedgie(data.seasonName, data.number);
  if (existing) {
    return NextResponse.json({ created: false, wedgie: existing });
  }

  // The game comes from the site's own game list, as when it is picked in the admin; its
  // date is the wedgie's date unless the caller sends one.
  const picked = await pickGame(db, data.gameName);
  if (!picked) {
    return NextResponse.json(
      { error: `Unknown game ${data.gameName}` },
      { status: 400 },
    );
  }

  // The team and opponent must be the two teams that played it, in either order
  const problem = wedgieGameProblem(data, picked);
  if (problem) {
    return NextResponse.json(
      {
        error: problem,
        game: {
          id: picked.id,
          name: picked.name,
          label: gameLabel(picked),
          homeTeam: picked.homeTeam,
          awayTeam: picked.awayTeam,
          date: picked.gameDate,
        },
      },
      { status: 400 },
    );
  }

  const record = {
    ...data,
    gameId: picked.id,
    gameName: picked.name,
    position: data.position ?? { x: 0, y: 0 },
    wedgieDate: data.wedgieDate
      ? new Date(data.wedgieDate).toISOString()
      : (wedgieDateForGame(picked) ?? new Date(picked.createdAt).toISOString()),
  };
  if (dryRun) {
    return NextResponse.json({
      dryRun: true,
      wedgie: { ...record, types },
    });
  }

  await db
    .insert(player)
    .values({ name: data.playerName })
    .onConflictDoNothing();
  await db
    .insert(team)
    .values([{ name: data.teamName }, { name: data.teamAgainstName }])
    .onConflictDoNothing();

  const [created] = await db.insert(wedgie).values(record).returning();
  if (created) {
    await syncWedgieTypes(db, created.id, types);
  }
  await maybeUpdateGlobalWedgieCount(db, data.seasonName);
  invalidateWedgieData([data]);

  return NextResponse.json({ created: true, wedgie: created });
}

// Every field is optional and only the ones sent change. Team and game are not here: a wedgie on
// the wrong game is deleted and added again.
const updateInput = key
  .extend({
    videoUrl: videoUrl.optional(),
    shoutouts: z.array(z.string().regex(SHOUTOUT_PATTERN)).optional(),
    playerName: z.string().min(2).optional(),
    // the court is drawn on a 0 to 100 grid both ways
    position: z
      .object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100) })
      .optional(),
    types: z.array(z.string()).min(1).optional(),
    period: period.optional(),
    gameClock: gameClock.optional(),
    teamScore: z.number().int().nullable().optional(),
    opponentScore: z.number().int().nullable().optional(),
    // a wedgie added from the live feed before NoDunks tweeted it gets his tweet once it comes
    noDunksTweet: z.object({ id: z.string() }).nullable().optional(),
  })
  .refine(
    (u) => Object.keys(u).some((k) => k !== "seasonName" && k !== "number"),
    {
      message: "Nothing to update",
    },
  );

export async function PATCH(request: Request) {
  if (!authorised(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const parsed = updateInput.safeParse(await readBody(request));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid update", issues: parsed.error.issues },
      { status: 400 },
    );
  }
  const { seasonName, number, videoUrl: video, types, ...fields } = parsed.data;
  const existing = await findWedgie(seasonName, number);
  if (!existing) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // A correction picks from the types the site already has, so a typo cannot add a new one
  if (types) {
    const known = await db.query.type.findMany({
      where: inArray(typeTable.name, types),
    });
    const unknown = types.filter((t) => !known.some((k) => k.name === t));
    if (unknown.length > 0) {
      return NextResponse.json(
        { error: `Unknown type ${unknown.join(", ")}` },
        { status: 400 },
      );
    }
  }

  if (fields.playerName) {
    await db
      .insert(player)
      .values({ name: fields.playerName })
      .onConflictDoNothing();
  }
  const set = {
    ...fields,
    ...(video && { videoUrl: { ...existing.videoUrl, ...video } }),
  };
  const [updated] =
    Object.keys(set).length > 0
      ? await db
          .update(wedgie)
          .set(set)
          .where(eq(wedgie.id, existing.id))
          .returning()
      : [existing];
  if (types) {
    await syncWedgieTypes(db, existing.id, types);
  }
  invalidateWedgieData([existing]);
  return NextResponse.json({ wedgie: updated, ...(types && { types }) });
}

export async function DELETE(request: Request) {
  if (!authorised(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const parsed = key.safeParse(await readBody(request));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid key" }, { status: 400 });
  }
  const [deleted] = await db
    .delete(wedgie)
    .where(
      and(
        eq(wedgie.seasonName, parsed.data.seasonName),
        eq(wedgie.number, parsed.data.number),
      ),
    )
    .returning();
  if (!deleted) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  invalidateWedgieData([deleted]);
  return NextResponse.json({ deleted: true, wedgie: deleted });
}
