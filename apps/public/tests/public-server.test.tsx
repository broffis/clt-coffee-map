import { afterEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => {
  const connect = vi.fn(async () => {});
  const close = vi.fn(async () => {});
  const find = vi.fn(() => ({ toArray: async () => [] }));
  const findOne = vi.fn(async () => null);
  class MongoClient {
    async connect() {
      await connect();
      return this;
    }
    db() {
      return { collection: () => ({ find, findOne }) };
    }
    close = close;
  }
  return { connect, close, find, findOne, MongoClient };
});

vi.mock("@tanstack/react-start/server-only", () => ({}));
vi.mock("mongodb", () => ({ MongoClient: fake.MongoClient }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
  vi.clearAllMocks();
});

describe("public MongoDB connection lifecycle", () => {
  it("closes its client after a prerender read", async () => {
    vi.stubEnv("MONGODB_URI", "mongodb://public.example.test");
    vi.stubEnv("MONGODB_DB_NAME", "public");
    vi.stubEnv("TSS_PRERENDERING", "true");
    const { serverPublicShopReader } = await import(
      "../src/public-data/public-server"
    );

    await expect(serverPublicShopReader.list()).resolves.toEqual([]);
    expect(fake.connect).toHaveBeenCalledOnce();
    expect(fake.close).toHaveBeenCalledOnce();
  });

  it("uses separate clients for concurrent prerender reads", async () => {
    vi.stubEnv("MONGODB_URI", "mongodb://public.example.test");
    vi.stubEnv("MONGODB_DB_NAME", "public");
    vi.stubEnv("TSS_PRERENDERING", "true");
    const { serverPublicShopReader } = await import(
      "../src/public-data/public-server"
    );

    await expect(
      Promise.all([
        serverPublicShopReader.list(),
        serverPublicShopReader.get("shop"),
      ]),
    ).resolves.toEqual([[], null]);
    expect(fake.connect).toHaveBeenCalledTimes(2);
    expect(fake.close).toHaveBeenCalledTimes(2);
  });

  it.each(["connect", "read", "close"] as const)(
    "reports a prerender %s failure and closes the client",
    async (failure) => {
      vi.stubEnv("MONGODB_URI", "mongodb://public.example.test");
      vi.stubEnv("MONGODB_DB_NAME", "public");
      vi.stubEnv("TSS_PRERENDERING", "true");
      if (failure === "connect")
        fake.connect.mockRejectedValueOnce(new Error("secret"));
      if (failure === "read")
        fake.find.mockImplementationOnce(() => {
          throw new Error("secret");
        });
      if (failure === "close")
        fake.close.mockRejectedValueOnce(new Error("secret"));
      const { serverPublicShopReader } = await import(
        "../src/public-data/public-server"
      );

      await expect(serverPublicShopReader.list()).rejects.toThrow(
        "Public shop data is unavailable.",
      );
      expect(fake.close).toHaveBeenCalledOnce();
    },
  );

  it("reuses a client for concurrent normal server reads", async () => {
    vi.stubEnv("MONGODB_URI", "mongodb://public.example.test");
    vi.stubEnv("MONGODB_DB_NAME", "public");
    vi.stubEnv("TSS_PRERENDERING", "false");
    const { serverPublicShopReader } = await import(
      "../src/public-data/public-server"
    );

    await expect(
      Promise.all([
        serverPublicShopReader.list(),
        serverPublicShopReader.get("shop"),
      ]),
    ).resolves.toEqual([[], null]);
    expect(fake.connect).toHaveBeenCalledOnce();
    expect(fake.close).not.toHaveBeenCalled();
  });
});
