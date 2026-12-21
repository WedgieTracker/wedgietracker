// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const queued: (() => Promise<void>)[] = [];
const after = vi.fn((fn: () => Promise<void>) => void queued.push(fn));
vi.mock("next/server", () => ({ after }));

const { tellButler } = await import("./butler");
const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);
const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);

beforeEach(() => {
  queued.length = 0;
  after.mockClear();
  fetchMock.mockReset().mockResolvedValue({ ok: true, status: 202 });
  logged.mockClear();
  vi.stubEnv("BUTLER_NEWS_URL", "https://butler.example/news");
  vi.stubEnv("BUTLER_NEWS_SECRET", "s3cret");
  vi.stubEnv("BUTLER_CF_ACCESS_CLIENT_ID", "id");
  vi.stubEnv("BUTLER_CF_ACCESS_CLIENT_SECRET", "cf");
});

describe("tellButler", () => {
  it("sends only the kind, after the response, with both locks", async () => {
    tellButler("reports");
    expect(fetchMock).not.toHaveBeenCalled();
    await queued[0]!();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://butler.example/news");
    expect(init.body).toBe('{"kind":"reports"}');
    expect(init.redirect).toBe("manual");
    expect(init.headers).toMatchObject({
      "x-wedgies-news-secret": "s3cret",
      "cf-access-client-id": "id",
      "cf-access-client-secret": "cf",
    });
  });

  it("does nothing until it is set up", () => {
    vi.stubEnv("BUTLER_NEWS_SECRET", undefined);
    tellButler("reports");
    expect(after).not.toHaveBeenCalled();
  });

  it("only logs when Butler is down, refuses, or there is no request", async () => {
    tellButler("coffee-names");
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    await expect(queued[0]!()).resolves.toBeUndefined();
    fetchMock.mockResolvedValueOnce({ ok: false, status: 302 });
    await expect(queued[0]!()).resolves.toBeUndefined();
    after.mockImplementationOnce(() => {
      throw new Error("outside a request");
    });
    expect(() => tellButler("reports")).not.toThrow();
    expect(logged).toHaveBeenCalledTimes(3);
  });
});
