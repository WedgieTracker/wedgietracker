import type { Metadata } from "next";
import { getWedgiesForSitemap } from "~/server/wedgie-meta";
import { AllWedgiesBody } from "../../../../AllWedgiesBody";
import { wedgieMetadata } from "../../../../metadata";

type Params = Promise<{ start: string; end: string; number: string }>;

/**
 * Where next.config.js sends /all-wedgies?season=2026-27&wedgie=5 (and ws/wn): the same page
 * with that wedgie's title. The address in the browser stays the query one, which is also the
 * canonical. Every wedgie is built ahead; later ones are built on their first visit and kept.
 */
export async function generateStaticParams() {
  const wedgies = await getWedgiesForSitemap();
  return wedgies.flatMap((w) => {
    const m = /^(\d{4})\/(\d{2})$/.exec(w.seasonName);
    return m ? [{ start: m[1]!, end: m[2]!, number: String(w.number) }] : [];
  });
}

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { start, end, number } = await params;
  return wedgieMetadata(`${start}-${end}`, Number(number));
}

export default function Page() {
  return <AllWedgiesBody />;
}
