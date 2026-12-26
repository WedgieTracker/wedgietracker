import SuperJSON, { type SuperJSONResult } from "superjson";
import { readyMadeFor } from "~/lib/ready-made";

/**
 * tRPC's fetch for the queries that have a file built ahead: asks for the file, and for the query
 * itself if the file can't be had (a season added since the build, or a failed request).
 */
export async function fetchReadyMade(
  url: RequestInfo | URL | string,
  init?: RequestInit,
): Promise<Response> {
  const asked = new URL(url instanceof Request ? url.url : url);
  const raw = asked.searchParams.get("input");
  const input = raw
    ? SuperJSON.deserialize(JSON.parse(raw) as SuperJSONResult)
    : undefined;
  const found = readyMadeFor(asked.pathname.split("/").pop() ?? "", input);

  if (found) {
    try {
      const response = await fetch(
        `${asked.origin}/api/data/${found.query}/${found.file}`,
        { signal: init?.signal },
      );
      if (
        response.ok &&
        response.headers.get("content-type")?.includes("application/json")
      ) {
        return response;
      }
    } catch (error) {
      if (init?.signal?.aborted) throw error;
    }
  }
  return fetch(url, init);
}
