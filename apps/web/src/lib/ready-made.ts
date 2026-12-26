/**
 * The lists the public pages ask for in the browser, as files built ahead
 * (app/api/data/[query]/[file]/route.ts). Vercel keeps one built copy for every region, like a
 * page, so a visitor somewhere new gets it without a function running. A tRPC response is only
 * kept by the region that asked, and each region's first visitor waited for the function.
 *
 * Only queries that give everyone the same answer, and only inputs that can be listed ahead.
 * Anything else has no file and goes to tRPC as before.
 */
const WITHOUT_INPUT = new Set([
  "wedgie.getAll",
  "season.getOpening",
  "season.getAllWithStats",
  "donations.getSeasonCoffees",
]);
const ALL = "all";
const OWN = "-own";
const SEASON = /^(\d{4}\/\d{2}|GEMS)$/;
const SEASON_FILE = /^(\d{4}-\d{2}|GEMS)$/;

export interface ReadyMade {
  query: string;
  file: string;
}

/** The file that answers a query, or null when it has none. */
export function readyMadeFor(query: string, input: unknown): ReadyMade | null {
  if (WITHOUT_INPUT.has(query)) {
    return input === undefined ? { query, file: ALL } : null;
  }
  const { season, includeOpponents = true } = (input ?? {}) as {
    season?: unknown;
    includeOpponents?: unknown;
  };
  if (typeof season !== "string") return null;
  const name = SEASON.test(season) ? season.replace("/", "-") : null;
  if (query === "wedgie.getBySeason") {
    return name ? { query, file: name } : null;
  }
  // "" is every season together
  if (query === "wedgie.getSeasonStandings" && (name ?? season === "")) {
    return { query, file: `${name ?? ALL}${includeOpponents ? "" : OWN}` };
  }
  return null;
}

/** The input a file was built from, or null when there is no such file. */
export function readyMadeInput({
  query,
  file,
}: ReadyMade): { input: unknown } | null {
  if (WITHOUT_INPUT.has(query)) {
    return file === ALL ? { input: undefined } : null;
  }
  if (query === "wedgie.getBySeason") {
    return SEASON_FILE.test(file)
      ? { input: { season: file.replace("-", "/") } }
      : null;
  }
  if (query === "wedgie.getSeasonStandings") {
    const includeOpponents = !file.endsWith(OWN);
    const name = includeOpponents ? file : file.slice(0, -OWN.length);
    if (name !== ALL && !SEASON_FILE.test(name)) return null;
    const season = name === ALL ? "" : name.replace("-", "/");
    return { input: { season, includeOpponents } };
  }
  return null;
}

/** Every file to build, for these seasons. */
export function readyMadeFiles(seasons: string[]): ReadyMade[] {
  return [
    ...[...WITHOUT_INPUT].map((query) => readyMadeFor(query, undefined)),
    ...["", ...new Set(seasons)].flatMap((season) => [
      readyMadeFor("wedgie.getBySeason", { season }),
      readyMadeFor("wedgie.getSeasonStandings", { season }),
      readyMadeFor("wedgie.getSeasonStandings", {
        season,
        includeOpponents: false,
      }),
    ]),
  ].filter((f) => f !== null);
}
