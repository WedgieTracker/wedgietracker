import { drizzle } from "drizzle-orm/libsql/http";
import { env } from "~/env";
import * as schema from "@wedgietracker/core/schema";

// Turso is only ever reached over HTTP. The package's main entry also loads the native SQLite
// binding on every cold start, so it is kept for the local `file:` databases that need it.
const { createClient } = env.TURSO_DATABASE_URL.startsWith("file:")
  ? await import("@libsql/client")
  : await import("@libsql/client/http");

const client = createClient({
  url: env.TURSO_DATABASE_URL,
  authToken: env.TURSO_AUTH_TOKEN,
});

export const db = drizzle(client, { schema });
