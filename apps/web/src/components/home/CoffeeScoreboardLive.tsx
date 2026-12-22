import { getSeasonCoffees } from "~/server/coffees";
import { getSeasonWedgieCount } from "~/server/season-wedgies";
import { CoffeeScoreboard } from "./CoffeeScoreboard";

/** The Coffees vs Wedgies board with this season's real numbers. */
export async function CoffeeScoreboardLive({
  className,
}: {
  className?: string;
} = {}) {
  const [{ season, coffees }, wedgies] = await Promise.all([
    getSeasonCoffees(),
    getSeasonWedgieCount(),
  ]);
  return (
    <CoffeeScoreboard
      season={season}
      coffees={coffees}
      wedgies={wedgies}
      className={className}
    />
  );
}

/** The board's shape with nothing in it, held while the numbers load. */
export function CoffeeScoreboardSkeleton() {
  return (
    <div aria-hidden="true" className="invisible w-full">
      <CoffeeScoreboard season="0000/00" coffees={0} wedgies={0} />
    </div>
  );
}
