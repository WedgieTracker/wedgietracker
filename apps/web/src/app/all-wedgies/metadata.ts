import { isGemsDate } from "@wedgietracker/core/utils/formatDate";
import type { Metadata } from "next";
import {
  buildAllWedgiesQuery,
  seasonFromParam,
} from "@wedgietracker/core/utils/allWedgiesUrl";
import { TEAMS } from "@wedgietracker/core/utils/teamAliases";
import { APP_URL, generateMetadata as pageMetadata } from "~/config/metadata";
import { getWedgieForMeta } from "~/server/wedgie-meta";

export const ALL_WEDGIES: Metadata = pageMetadata({
  title: "All Wedgies",
  description:
    "All wedgies, how many times a basketball gets stuck between the backboard and the rim.",
  canonical: `${APP_URL}/all-wedgies`,
});

const teamName = (code: string) =>
  TEAMS.find((t) => t.code === code)?.fullName ?? code;

function youtubeThumbnail(url: string | undefined) {
  const id = url?.match(/(?:v=|youtu\.be\/|shorts\/)([\w-]{11})/)?.[1];
  return id ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : undefined;
}

function ordinal(n: number) {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${{ 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th"}`;
}

/**
 * A link to one wedgie (?season=2026-27&wedgie=5, or the older ws/wn) gets its own title,
 * description and canonical address, so each can be listed in the sitemap without reading
 * as a copy of All Wedgies. next.config.js rewrites those links to /all-wedgies/w/[start]/[end]/[number],
 * which is built ahead and cached, so /all-wedgies itself never has to read the URL on the server.
 */
export async function wedgieMetadata(
  season: string,
  number: number,
): Promise<Metadata> {
  if (!Number.isInteger(number) || number < 1) return ALL_WEDGIES;
  const w = await getWedgieForMeta(seasonFromParam(season), number);
  if (!w) return ALL_WEDGIES;

  // the date is the tip-off in US Eastern time written as if UTC; GEMS
  // wedgies have no real date (stored as a zero timestamp), so none is said
  const gems = isGemsDate(new Date(w.wedgieDate));
  const night = new Date(w.wedgieDate).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const types = w.wedgieToTypes.map((t) => t.type.name.toLowerCase());
  const shot = types.length ? `${types.join(", ")} ` : "";
  return pageMetadata({
    title: `${w.playerName}, Wedgie No. ${w.number} of ${w.seasonName}`,
    description: `${w.playerName}'s ${shot}wedgie for the ${teamName(w.teamName)} against the ${teamName(w.teamAgainstName)}${gems ? "" : ` on ${night}`}, the ${ordinal(w.number)} of the ${w.seasonName} season. Watch the clip on WedgieTracker.`,
    image: youtubeThumbnail(w.videoUrl?.youtube),
    canonical: `${APP_URL}/all-wedgies?${buildAllWedgiesQuery({
      season: w.seasonName,
      wedgie: w.number,
    })}`,
  });
}
