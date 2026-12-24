import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.fn();
const authLoaded = vi.fn();
vi.mock("~/server/auth", () => {
  authLoaded();
  return { auth };
});
vi.mock("~/server/db", () => ({ db: {} }));

const {
  createCallerFactory,
  createTRPCContext,
  createTRPCRouter,
  protectedProcedure,
  publicProcedure,
} = await import("./trpc");

const createCaller = createCallerFactory(
  createTRPCRouter({
    open: publicProcedure.query(() => "open"),
    admin: protectedProcedure.query(() => "admin"),
  }),
);
const caller = async () => createCaller(await createTRPCContext({}));

describe("the session in the tRPC context", () => {
  beforeEach(() => {
    auth.mockReset();
    vi.stubEnv("ADMIN_EMAILS", "admin@example.com");
  });
  afterEach(() => vi.unstubAllEnvs());

  // First, while nothing else has loaded it.
  it("doesn't load Auth.js for a public call", async () => {
    await expect((await caller()).open()).resolves.toBe("open");
    expect(authLoaded).not.toHaveBeenCalled();
  });

  it("turns away a visitor who isn't signed in", async () => {
    auth.mockResolvedValue(null);
    await expect((await caller()).admin()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
  });

  it("turns away an email that isn't on the list", async () => {
    auth.mockResolvedValue({ user: { email: "someone@example.com" } });
    await expect((await caller()).admin()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("lets an admin in", async () => {
    auth.mockResolvedValue({ user: { email: "admin@example.com" } });
    await expect((await caller()).admin()).resolves.toBe("admin");
  });
});
