"use client";

import { useQuery } from "@tanstack/react-query";
import { useTRPC } from "~/trpc/react";
import { CoffeeScoreboard, CoffeeScoreboardSkeleton } from "./CoffeeScoreboard";

/**
 * The Coffees vs Wedgies board, with its numbers read in the browser from the CDN. For the
 * per-wedgie pages: with the numbers in the page itself, one coffee or one wedgie meant building
 * all of them again.
 */
export function CoffeeScoreboardClient({ className }: { className?: string }) {
  const api = useTRPC();
  const { data } = useQuery(api.donations.getSeasonCoffees.queryOptions());
  if (!data) return <CoffeeScoreboardSkeleton />;
  return <CoffeeScoreboard {...data} className={className} />;
}
