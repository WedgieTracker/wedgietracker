"use client";

import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import {
  loggerLink,
  httpBatchLink,
  httpLink,
  createTRPCClient,
  splitLink,
} from "@trpc/client";
import { createTRPCContext } from "@trpc/tanstack-react-query";
import { useState } from "react";
import SuperJSON from "superjson";
import { GAME_DATA_PATHS } from "@wedgietracker/core/utils/gameDataPaths";

import { readyMadeFor } from "~/lib/ready-made";
import { type AppRouter } from "~/server/api/root";
import { createQueryClient } from "./query-client";
import { fetchReadyMade } from "./ready-made-fetch";

let clientQueryClientSingleton: QueryClient | undefined = undefined;
const getQueryClient = () => {
  if (typeof window === "undefined") {
    // Server: always make a new query client
    return createQueryClient();
  }
  // Browser: use singleton pattern to keep the same query client
  return (clientQueryClientSingleton ??= createQueryClient());
};

export const { TRPCProvider, useTRPC } = createTRPCContext<AppRouter>();

export function TRPCReactProvider(props: { children: React.ReactNode }) {
  const queryClient = getQueryClient();

  const [trpcClient] = useState(() => {
    const options = {
      transformer: SuperJSON,
      url: getBaseUrl() + "/api/trpc",
      headers: () => {
        const headers = new Headers();
        headers.set("x-trpc-source", "nextjs-react");
        return headers;
      },
    };
    return createTRPCClient<AppRouter>({
      links: [
        loggerLink({
          enabled: (op) =>
            process.env.NODE_ENV === "development" ||
            (op.direction === "down" && op.result instanceof Error),
        }),
        // The lists the pages show come as files built ahead (see ~/lib/ready-made.ts).
        splitLink({
          condition: (op) =>
            op.type === "query" && readyMadeFor(op.path, op.input) !== null,
          true: httpLink({ ...options, fetch: fetchReadyMade }),
          // Not httpBatchStreamLink: a streamed batch sends its headers before
          // any procedure runs, so Vercel's CDN could never cache it (see
          // ~/server/api/cdn-cache.ts) and every visit ran the function.
          //
          // Two batches, so a game update clears the CDN's copy of the game
          // numbers and never of the wedgies asked for at the same time.
          false: splitLink({
            condition: (op) => GAME_DATA_PATHS.has(op.path),
            true: httpBatchLink(options),
            false: httpBatchLink(options),
          }),
        }),
      ],
    });
  });

  return (
    <QueryClientProvider client={queryClient}>
      <TRPCProvider trpcClient={trpcClient} queryClient={queryClient}>
        {props.children}
      </TRPCProvider>
    </QueryClientProvider>
  );
}

function getBaseUrl() {
  if (typeof window !== "undefined") return window.location.origin;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return `http://localhost:${process.env.PORT ?? 3000}`;
}
