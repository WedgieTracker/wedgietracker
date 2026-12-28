/**
 * Run `build` or `dev` with `SKIP_ENV_VALIDATION` to skip env validation. This is especially useful
 * for Docker builds.
 */
import "./src/env.js";

/** @type {import("next").NextConfig} */
const config = {
  typescript: {
    // Type checking is handled by tsc (TypeScript native) in the CI pipeline
    ignoreBuildErrors: true,
  },
  experimental: {
    // TypeScript 7 ships the native Go compiler, which has no JS compiler API
    // for Next.js to call into. Drive the tsc CLI instead.
    useTypeScriptCli: true,
  },
  cacheComponents: true,
  cacheLife: {
    // Wedgie data: kept on the server for a day, since every write refreshes it (see
    // server/cache.ts). `stale` is how long a browser reuses a page it already has before
    // asking again; the "days" profile's 5 minutes meant that, with the site open, a new
    // wedgie could show the old numbers until a reload. 30 s is the lowest Next allows, and
    // the browser's next ask is answered by the CDN, so it costs no function time.
    wedgie: { stale: 30, revalidate: 60 * 60 * 24, expire: 60 * 60 * 24 * 7 },
  },
  // Next renders a page afresh, skipping the CDN copy, for bots it thinks can't read streamed
  // metadata, at about 0.7 s of function CPU each time. Its own list includes the search crawlers
  // (Bing, DuckDuckGo, Baidu, Yandex...), which were nearly all of that traffic and read the built
  // pages fine: those carry their title and tags in <head>. So this is Next's list with only the
  // link-preview bots left, which must find a wedgie's tags in <head> however its page was made.
  htmlLimitedBots:
    /facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|redditbot|tumblr|vkShare|quora link preview|bitlybot/,
  // @wedgietracker/core ships raw TypeScript from the workspace
  transpilePackages: ["@wedgietracker/core", "@libsql/client"],
  async headers() {
    // The files in public/ have no content hash in their names, so Vercel
    // sends them with max-age=0 and browsers ask for them again on every page.
    // A day lets a visitor keep them between pages; a change still shows by
    // the next day, and the CDN copy is replaced on every deploy.
    const day = "public, max-age=86400, stale-while-revalidate=604800";
    return [
      {
        source:
          "/:file(logo\\.svg|favicon\\.svg|favicon\\.ico|apple-touch-icon\\.png|app-store-badge\\.svg|manifest\\.json|github-logo-dark\\.svg|github-logo-light\\.svg|logo-email\\.png|opengraph-image\\.png)",
        headers: [{ key: "Cache-Control", value: day }],
      },
      {
        source: "/fonts/:path*",
        headers: [{ key: "Cache-Control", value: day }],
      },
    ];
  },
  async rewrites() {
    // A link to one wedgie needs its own title and canonical (see app/all-wedgies/metadata.ts).
    // Reading the query in /all-wedgies would run a function on every visit, so the router sends
    // these links to a route built ahead instead; the browser keeps the query address. Done here,
    // in Vercel's routing, so it costs no function time. Seasons are "2026-27" (or "2026/27" in
    // older ws links); anything else, like season=all, stays on the plain page.
    const season = "(?<start>\\d{4})[-/](?<end>\\d{2})";
    const number = "(?<number>[1-9]\\d*)";
    return {
      beforeFiles: [
        // Built as an ordinary route so it can be refreshed: see app/api/sitemap/route.ts
        { source: "/sitemap.xml", destination: "/api/sitemap" },
        {
          source: "/all-wedgies",
          has: [
            { type: "query", key: "season", value: season },
            { type: "query", key: "wedgie", value: number },
          ],
          destination: "/all-wedgies/w/:start/:end/:number",
        },
        {
          source: "/all-wedgies",
          missing: [{ type: "query", key: "season" }],
          has: [
            { type: "query", key: "ws", value: season },
            { type: "query", key: "wn", value: number },
          ],
          destination: "/all-wedgies/w/:start/:end/:number",
        },
      ],
    };
  },
  async redirects() {
    return [
      // A short link to the iOS app for posts and bios. Kept temporary so it can
      // point elsewhere later. Same URL as APP_STORE_URL in AppStoreBadge.tsx.
      {
        source: "/app",
        destination: "https://apps.apple.com/app/wedgietracker/id6811376841",
        permanent: false,
      },
      // A short link to the TRMNL recipe, with the WedgieTracker referral code
      // that gives buyers a discount. Same URL as the TRMNL icon in SocialIcons.tsx.
      {
        source: "/trmnl",
        destination:
          "https://trmnl.com/recipes/wedgietracker-501111?ref=WedgieTracker",
        permanent: false,
      },
    ];
  },
};

export default config;
