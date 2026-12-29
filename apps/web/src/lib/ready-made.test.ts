import { describe, expect, it } from "vitest";
import { readyMadeFiles, readyMadeFor, readyMadeInput } from "./ready-made";

describe("ready-made lists", () => {
  it("names a file for what the pages ask, and nothing else", () => {
    const file = (query: string, input?: unknown) =>
      readyMadeFor(query, input)?.file ?? null;
    expect(file("wedgie.getAll")).toBe("all");
    expect(file("wedgie.getBySeason", { season: "2026/27" })).toBe("2026-27");
    expect(file("wedgie.getBySeason", { season: "GEMS" })).toBe("GEMS");
    expect(file("wedgie.getSeasonStandings", { season: "" })).toBe("all");
    expect(
      file("wedgie.getSeasonStandings", {
        season: "2025/26",
        includeOpponents: false,
      }),
    ).toBe("2025-26-own");

    expect(file("wedgie.getBySeason", { season: "" })).toBeNull();
    expect(file("wedgie.getBySeason", { season: "../x" })).toBeNull();
    expect(file("wedgie.getSeasonStandings", { season: "x" })).toBeNull();
    expect(file("wedgie.getSeasonStandings")).toBeNull();
    // per person, or cleared by every game update
    expect(file("report.list", {})).toBeNull();
    expect(file("wedgie.getStats")).toBeNull();
    expect(file("admin.getGlobal")).toBeNull();
  });

  it("builds each file once, from the input that asks for it", () => {
    const files = readyMadeFiles(["2026/27", "2025/26", "GEMS", "2026/27"]);
    // 4 without input, 3 seasons with 3 files each, and 2 standings of all time
    expect(files).toHaveLength(4 + 9 + 2);
    expect(new Set(files.map((f) => `${f.query}/${f.file}`)).size).toBe(15);
    for (const f of files) {
      expect(readyMadeFor(f.query, readyMadeInput(f)!.input)).toEqual(f);
    }
  });

  it("has no input for a file that doesn't exist", () => {
    for (const [query, file] of [
      ["wedgie.getAll", "2026-27"],
      ["wedgie.getBySeason", "all"],
      ["wedgie.getBySeason", "2026-27-own"],
      ["wedgie.getSeasonStandings", "-own"],
      ["wedgie.delete", "all"],
      ["report.list", "all"],
    ] as const) {
      expect(readyMadeInput({ query, file })).toBeNull();
    }
  });
});
