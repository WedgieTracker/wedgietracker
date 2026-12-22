import { describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ cacheTag: vi.fn(), cacheLife: vi.fn() }));
vi.mock("~/server/db", () => ({ db: {} }));
const { pickPreviousSeason } = await import("./opening-season");

const s = (name: string, wedgies: number) => ({ name, wedgies });

describe("pickPreviousSeason", () => {
  it("is null once the current season has a wedgie", () => {
    expect(
      pickPreviousSeason("2026/27", [s("2025/26", 60), s("2026/27", 1)]),
    ).toBeNull();
  });

  it("is the newest earlier season with wedgies, whatever the order", () => {
    const seasons = [s("2023/24", 80), s("2025/26", 0), s("2024/25", 60)];
    expect(pickPreviousSeason("2026/27", seasons)).toBe("2024/25");
  });

  it("is never GEMS or a later season", () => {
    const seasons = [s("GEMS", 9), s("2027/28", 3), s("2024/25", 60)];
    expect(pickPreviousSeason("2026/27", seasons)).toBe("2024/25");
  });

  it("is null when no earlier season has wedgies", () => {
    expect(pickPreviousSeason("2026/27", [s("GEMS", 9)])).toBeNull();
  });
});
