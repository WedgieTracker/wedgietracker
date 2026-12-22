import {
  QueryCache,
  QueryClient,
  QueryClientProvider,
  focusManager,
} from "@tanstack/react-query";
import { httpBatchLink, createTRPCClient, splitLink } from "@trpc/client";
import { useEffect, useState } from "react";
import { AppState } from "react-native";
import SuperJSON from "superjson";

import { GAME_DATA_PATHS } from "@wedgietracker/core/utils/gameDataPaths";
import { TRPCProvider, getTrpcUrl } from "./api";
import { report } from "./observability";
import type { AppRouter } from "@wedgietracker/web/api";

/**
 * The server serialises with SuperJSON (see apps/web/src/trpc/react.tsx), so
 * the transformer has to match or dates come back as strings.
 *
 * We use httpBatchLink, as the web app does, and not httpBatchStreamLink:
 * streaming on React Native needs TextDecoderStream/ReadableStream polyfills,
 * and nothing in this app streams.
 */
export function ApiProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        // Every screen reads through tRPC, so one handler here is the whole
        // failure surface. It fires only once `retry` is exhausted, which
        // keeps a flaky connection from filing an issue.
        queryCache: new QueryCache({
          onError: (error, query) => {
            report(`trpc.${procedureOf(query.queryKey)}`, error);
          },
        }),
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
            retry: 2,
          },
        },
      }),
  );

  const [trpcClient] = useState(() => {
    const options = {
      url: getTrpcUrl(),
      transformer: SuperJSON,
      headers: () => ({ "x-trpc-source": "expo-ios" }),
    };
    return createTRPCClient<AppRouter>({
      links: [
        // Two batches, so a game update on the server clears the CDN's copy of
        // the game numbers and not of the wedgies asked for at the same time.
        splitLink({
          condition: (op) => GAME_DATA_PATHS.has(op.path),
          true: httpBatchLink(options),
          false: httpBatchLink(options),
        }),
      ],
    });
  });

  // React Query refetches stale data when the window regains focus, but React
  // Native has no window. Without this, reopening the app from the background
  // kept showing whatever it loaded last, so a wedgie already on the site was
  // missing until a pull-to-refresh or until iOS killed the app.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (status) => {
      focusManager.setFocused(status === "active");
    });
    return () => subscription.remove();
  }, []);

  return (
    <TRPCProvider trpcClient={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </TRPCProvider>
  );
}

/**
 * `["wedgie","getAll"], { ... }` becomes `wedgie.getAll`.
 *
 * The procedure alone, never the input: it names the failure precisely enough
 * to give each one its own Sentry issue, without carrying a payload along.
 */
function procedureOf(queryKey: readonly unknown[]): string {
  const path = queryKey[0];
  return Array.isArray(path) ? path.join(".") : "unknown";
}
