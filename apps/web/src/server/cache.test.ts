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
  expect(revalidateTag).toHaveBeenLastCalledWith("wedgie-data", { expire: 0 });
});
