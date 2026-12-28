import { describe, expect, it } from "vitest";
import { NUMBERS_AHEAD, wedgieParams } from "./wedgie-params";

const of = (params: ReturnType<typeof wedgieParams>, start: string) =>
  params.filter((p) => p.start === start);

describe("wedgieParams", () => {
  const params = wedgieParams([
    { seasonName: "2025/26", number: 1 },
    { seasonName: "2025/26", number: 2 },
    { seasonName: "2026/27", number: 1 },
    { seasonName: "GEMS", number: 9 },
  ]);

  it("builds only the wedgies there are for past seasons", () => {
    expect(of(params, "2025").map((p) => p.number)).toEqual(["0", "1", "2"]);
  });

  it("builds the numbers to come for the latest season and the next, each once", () => {
    for (const [start, end] of [
      ["2026", "27"],
      ["2027", "28"],
    ] as const) {
      const season = of(params, start);
      expect(season).toHaveLength(NUMBERS_AHEAD + 1);
      expect(new Set(season.map((p) => p.number)).size).toBe(NUMBERS_AHEAD + 1);
      expect(season.every((p) => p.end === end)).toBe(true);
    }
  });

  it("lists No. 0 first in every season, so no wedgie's data is kept in a partial page", () => {
    const first = new Map<string, string>();
    for (const p of params)
      if (!first.has(p.start)) first.set(p.start, p.number);
    expect([...first.values()]).toEqual(["0", "0", "0"]);
  });

  it("keeps a wedgie past the numbers built ahead", () => {
    const n = NUMBERS_AHEAD + 5;
    expect(wedgieParams([{ seasonName: "2026/27", number: n }])).toContainEqual(
      {
        start: "2026",
        end: "27",
        number: String(n),
      },
    );
  });

  it("writes the turn of the century as 00, and skips names that aren't seasons", () => {
    expect(
      of(wedgieParams([{ seasonName: "2098/99", number: 1 }]), "2099")[0]?.end,
    ).toBe("00");
    expect(wedgieParams([{ seasonName: "GEMS", number: 1 }])).toEqual([]);
  });
});
