import { after } from "next/server";

/** What Butler should look at again: /api/reports, /api/external/coffee-names or, when a wedgie was
 * added, changed or removed, /api/external/recap. */
export type ButlerNews = "reports" | "coffee-names" | "wedgies";

/** How long to wait before the one other try, when Butler can't be reached. */
const RETRY_MS = 3000;

/**
 * Tells Butler, the admin's assistant, that there is something new to read, so it doesn't have to
 * keep asking. It carries no data: Butler then reads the news with its own key, as it also does
 * once a day in case one of these was lost. Sent after the visitor has their answer, and never
 * throws, so Butler being offline can't slow down or fail what they were doing. Does nothing
 * unless BUTLER_NEWS_URL and BUTLER_NEWS_SECRET are set.
 */
export function tellButler(kind: ButlerNews) {
  const {
    BUTLER_NEWS_URL: url,
    BUTLER_NEWS_SECRET: secret,
    BUTLER_CF_ACCESS_CLIENT_ID: accessId,
    BUTLER_CF_ACCESS_CLIENT_SECRET: accessSecret,
  } = process.env;
  if (!url || !secret) return;

  const post = () =>
    fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-wedgies-news-secret": secret,
        // The Cloudflare Access service token in front of app.riccardo.lol.
        ...(accessId && accessSecret
          ? {
              "cf-access-client-id": accessId,
              "cf-access-client-secret": accessSecret,
            }
          : {}),
      },
      body: JSON.stringify({ kind }),
      // Access answers a bad token with a redirect to its sign-in page, which would read as a 200.
      redirect: "manual",
      signal: AbortSignal.timeout(5000),
    });

  const send = async () => {
    try {
      // Tried again once if it can't be reached or is failing; a refusal (3xx, 4xx) would only repeat.
      let res = await post().catch(() => null);
      if (!res || res.status >= 500) {
        await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
        res = await post();
      }
      if (!res.ok) console.error(`Butler news (${kind}): HTTP ${res.status}`);
    } catch (error) {
      console.error(`Butler news (${kind}) failed`, error);
    }
  };

  try {
    after(send);
  } catch (error) {
    // Outside a request there is nothing to run after.
    console.error(`Butler news (${kind}) not sent`, error);
  }
}
