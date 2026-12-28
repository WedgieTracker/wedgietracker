import { Suspense } from "react";
import { AllWedgiesPage } from "~/components/all-wedgies/AllWedgiesPage";
import { AllWedgiesSkeleton } from "~/components/all-wedgies/AllWedgiesSkeleton";
import { PageLayout } from "~/components/layout/PageLayout";
import { ExploreFooter } from "~/components/shared/ExploreFooter";

/** The All Wedgies page, the same for /all-wedgies and for a link to one wedgie. */
export function AllWedgiesBody() {
  return (
    <PageLayout>
      <div className="flex flex-col lg:flex-row">
        <div className="flex w-full flex-col items-center justify-center gap-8 px-4 py-4 md:gap-8 md:py-8 lg:px-8 lg:py-8">
          <Suspense fallback={<AllWedgiesSkeleton />}>
            <AllWedgiesPage />
          </Suspense>
          <ExploreFooter
            scoreInBrowser
            className="max-w-7xl md:grid-cols-[1.15fr_1fr]"
            links={[
              { title: "Standings", url: "/standings" },
              { title: "Stats for nerds", url: "/stats-for-nerds" },
              { title: "Seasons history", url: "/seasons-history" },
            ]}
          />
        </div>
      </div>
    </PageLayout>
  );
}
