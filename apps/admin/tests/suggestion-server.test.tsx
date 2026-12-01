import { afterEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => {
  const inbox = {
    find: vi.fn(() => ({ toArray: async () => [] })),
    updateOne: vi.fn(async () => ({ matchedCount: 1 })),
    deleteOne: vi.fn(async () => ({ deletedCount: 1 })),
    createIndex: vi.fn(async () => "suggestion-expiry"),
  };
  const connect = vi.fn(async () => {});
  const close = vi.fn(async () => {});
  class MongoClient {
    async connect() {
      await connect();
      return this;
    }
    db() {
      return { collection: () => inbox };
    }
    close = close;
  }
  return { inbox, connect, close, MongoClient };
});

vi.mock("@tanstack/react-start/server-only", () => ({}));
vi.mock("mongodb", () => ({ MongoClient: fake.MongoClient }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
  vi.clearAllMocks();
});

describe("private suggestion server repository", () => {
  it("uses the separately configured inbox database", async () => {
    vi.stubEnv("SUGGESTIONS_MONGODB_URI", "mongodb://private.example.test");
    vi.stubEnv("SUGGESTIONS_MONGODB_DB_NAME", "inbox");
    const { serverSuggestionRepository } = await import(
      "../src/suggestions/suggestion-server"
    );
    expect(await serverSuggestionRepository.list()).toEqual([]);
    await serverSuggestionRepository.setRetained("s1", true);
    expect(fake.connect).toHaveBeenCalledOnce();
    expect(fake.inbox.updateOne).toHaveBeenCalledOnce();
  });

  it("surfaces connection failure without leaking its contents", async () => {
    vi.stubEnv("SUGGESTIONS_MONGODB_URI", "mongodb://private.example.test");
    vi.stubEnv("SUGGESTIONS_MONGODB_DB_NAME", "inbox");
    fake.connect.mockRejectedValueOnce(new Error("secret"));
    const { serverSuggestionRepository } = await import(
      "../src/suggestions/suggestion-server"
    );
    await expect(serverSuggestionRepository.list()).rejects.toMatchObject({
      code: "unavailable",
      message: "Could not connect to the database.",
    });
    expect(fake.close).toHaveBeenCalledOnce();
  });
});
