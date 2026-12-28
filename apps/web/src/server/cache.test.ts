// @vitest-environment node
import { expect, it, vi } from "vitest";

const revalidateTag = vi.fn();
const tellButler = vi.fn();
vi.mock("next/cache", () => ({ revalidateTag }));
vi.mock("~/server/services/butler", () => ({ tellButler }));

const { invalidateGameData, invalidateWedgieData } = await import("./cache");

it("tells Butler about a wedgie change, not about a routine game update", () => {
  invalidateGameData();
  expect(tellButler).not.toHaveBeenCalled();
  invalidateWedgieData();
  expect(tellButler).toHaveBeenCalledExactlyOnceWith("wedgies");
  expect(revalidateTag).toHaveBeenCalledWith("wedgie-data", { expire: 0 });
});

const cleared = (run: () => void) => {
  revalidateTag.mockClear();
  run();
  return revalidateTag.mock.calls.map(([tag]) => tag as string);
};

it("clears only the pages of the wedgies that changed, or all of them when it isn't told", () => {
  const w = { seasonName: "2026/27", number: 5 };
  expect(cleared(() => invalidateWedgieData())).toEqual([
    "wedgie-data",
    "wedgie-pages",
  ]);
  // moved from No. 5 to No. 6: both addresses change
  expect(cleared(() => invalidateWedgieData([w, { ...w, number: 6 }]))).toEqual(
    ["wedgie-data", "wedgie-page:2026/27:5", "wedgie-page:2026/27:6"],
  );
  expect(cleared(() => invalidateWedgieData([w, w]))).toHaveLength(2);
});
