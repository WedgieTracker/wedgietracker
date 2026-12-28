import { Suspense } from "react";
import { Cta } from "./Cta";
import { CoffeeScoreboardSkeleton } from "~/components/home/CoffeeScoreboard";
import { CoffeeScoreboardClient } from "~/components/home/CoffeeScoreboardClient";
import { CoffeeScoreboardLive } from "~/components/home/CoffeeScoreboardLive";

const BOARD = "flex h-full flex-col justify-between";

/**
 * The foot of the inner pages: links to the other pages and the newsletter on
 * one side, the Coffees vs Wedgies board on the other. Stacked on phones.
 */
export function ExploreFooter({
  links,
  className = "max-w-5xl md:grid-cols-[1.15fr_1fr]",
  scoreInBrowser = false,
}: {
  links: { title: string; url: string }[];
  /** The width (to match the page's content) and the columns, if side by side. */
  className?: string;
  /** Read the board's numbers in the browser, so the page isn't rebuilt when they change. */
  scoreInBrowser?: boolean;
}) {
  return (
    <div
      className={`mx-auto mt-8 grid w-full items-stretch gap-6 md:mt-12 ${className}`}
    >
      <Cta links={links} />
      {scoreInBrowser ? (
        <CoffeeScoreboardClient className={BOARD} />
      ) : (
        <Suspense fallback={<CoffeeScoreboardSkeleton />}>
          <CoffeeScoreboardLive className={BOARD} />
        </Suspense>
      )}
    </div>
  );
}
