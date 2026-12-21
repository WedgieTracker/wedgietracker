import type { Metadata } from "next";
import { getWedgiesForSitemap } from "~/server/wedgie-meta";
import { AllWedgiesBody } from "../../../../AllWedgiesBody";
import { wedgieMetadata } from "../../../../metadata";
import { wedgieParams } from "../../../../wedgie-params";

type Params = Promise<{ start: string; end: string; number: string }>;

/**
 * Where next.config.js sends /all-wedgies?season=2026-27&wedgie=5 (and ws/wn): the same page
 * with that wedgie's title. The address in the browser stays the query one, which is also the
 * canonical. Every wedgie is built ahead, and so are the numbers still to come (see wedgie-params.ts).
 */
export async function generateStaticParams() {
  return wedgieParams(await getWedgiesForSitemap());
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
