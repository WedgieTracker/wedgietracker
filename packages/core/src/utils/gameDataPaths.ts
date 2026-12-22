/**
 * The public queries that read the games or the season's totals, which change about ten times on a
 * game night. The website clears their CDN copies on every game update (invalidateGameData in
 * apps/web/src/server/cache.ts), and with them any batch they are in, so the website and
 * the app ask for them in a batch of their own.
 */
export const GAME_DATA_PATHS: ReadonlySet<string> = new Set([
  "admin.getGlobal",
  "season.getAll",
  "season.getAllWithStats",
  "season.getAllWithGameCount",
  "season.getSeasonalProgressChartData",
  "wedgie.getStats",
  "wedgie.getNerdStats",
  "wedgie.getNerdExtras",
  "wedgie.getPaceBreakdown",
]);
