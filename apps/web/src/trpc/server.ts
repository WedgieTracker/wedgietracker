import "server-only";

import { cache } from "react";

import { createCaller } from "~/server/api/root";
import { createTRPCContext } from "~/server/api/trpc";

/**
 * This wraps the `createTRPCContext` helper and provides the required context for the tRPC API when
 * handling a tRPC call from a React Server Component.
 *
 * Headers are not passed eagerly so that public procedures can be called
 * inside "use cache" scopes without triggering dynamic API access.
 */
const createContext = cache(async () => {
  return createTRPCContext({});
});

/**
 * Calls procedures directly from Server Components. Nothing here prefetches
 * for the client, so there is no query cache to hydrate.
 */
export const api = createCaller(createContext);
