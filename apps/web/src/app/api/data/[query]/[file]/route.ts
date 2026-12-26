import superjson from "superjson";

import { readyMadeFiles, readyMadeInput } from "~/lib/ready-made";
import { donationsRouter } from "~/server/api/routers/donations";
import { seasonRouter } from "~/server/api/routers/season";
import { wedgieRouter } from "~/server/api/routers/wedgie";
import {
  createCallerFactory,
  createTRPCContext,
  createTRPCRouter,
} from "~/server/api/trpc";
import { db } from "~/server/db";

const createCaller = createCallerFactory(
  createTRPCRouter({
    wedgie: wedgieRouter,
    season: seasonRouter,
    donations: donationsRouter,
  }),
);

/** The season table lists a new season before its first wedgie. */
export async function generateStaticParams() {
  const seasons = await db.query.season.findMany({ columns: { name: true } });
  return readyMadeFiles(seasons.map((s) => s.name));
}

/**
 * The same answer as /api/trpc/<query>, built ahead (see lib/ready-made.ts). The queries' own
 * cache tags carry over, so whatever clears the pages clears these too.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ query: string; file: string }> },
) {
  const { query, file } = await params;
  const asked = readyMadeInput({ query, file });
  if (!asked) return Response.json(null, { status: 404 });

  const [router, procedure] = query.split(".") as [string, string];
  const caller = createCaller(await createTRPCContext({})) as unknown as Record<
    string,
    Record<string, (input: unknown) => Promise<unknown>>
  >;
  const data = await caller[router]![procedure]!(asked.input);
  return Response.json({ result: { data: superjson.serialize(data) } });
}
