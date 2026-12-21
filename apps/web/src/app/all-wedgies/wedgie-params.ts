/** More than any season has had (74 in 2025/26). */
export const NUMBERS_AHEAD = 120;

/**
 * The per-wedgie pages to build: every wedgie so far, plus the numbers still to come this season
 * and next. A page first asked for after the build runs a function on every visit, and gets its
 * title and tags streamed into <body>, where search crawlers may not look. One built ahead says
 * "All Wedgies" until its wedgie is added; that clears the `wedgie-data` tag, and the page is
 * rebuilt with the wedgie's own tags and kept on the CDN.
 */
export function wedgieParams(
  wedgies: { seasonName: string; number: number }[],
): { start: string; end: string; number: string }[] {
  const seasons = new Map<string, Set<number>>();
  const add = (start: string, end: string, number: number) => {
    const key = `${start}/${end}`;
    seasons.set(key, (seasons.get(key) ?? new Set()).add(number));
  };

  let latest = 0;
  for (const w of wedgies) {
    const m = /^(\d{4})\/(\d{2})$/.exec(w.seasonName);
    if (!m) continue;
    add(m[1]!, m[2]!, w.number);
    latest = Math.max(latest, Number(m[1]));
  }
  if (latest) {
    for (const year of [latest, latest + 1]) {
      const end = String((year + 1) % 100).padStart(2, "0");
      for (let n = 1; n <= NUMBERS_AHEAD; n++) add(String(year), end, n);
    }
  }

  return [...seasons].flatMap(([season, numbers]) => {
    const [start, end] = season.split("/") as [string, string];
    return [...numbers].map((n) => ({ start, end, number: String(n) }));
  });
}
