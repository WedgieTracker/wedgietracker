import { QueryClient } from "@tanstack/react-query";

export const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        // Data stays fresh for a minute, so moving between pages doesn't
        // refetch what was just loaded.
        staleTime: 60 * 1000,
      },
    },
  });
