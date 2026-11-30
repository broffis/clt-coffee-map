import { afterEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => {
  const indexes = vi.fn(async () => [
    { key: { expiresAt: 1 }, expireAfterSeconds: 0 },
  ]);
  const rate = {
    indexes,
    findOneAndUpdate: vi.fn(async () => ({
      _id: "pseudonym",
      attempts: [new Date()],
      expiresAt: new Date(),
    })),
  };
  const inbox = {
    indexes,
    insertOne: vi.fn(async () => ({ acknowledged: true })),
  };
  const connect = vi.fn(async () => {});
  const close = vi.fn(async () => {});
  class MongoClient {
    async connect() {
      await connect();
      return this;
    }
    db() {
      return {
        collection(name: string) {
          return name === "suggestionRateLimits" ? rate : inbox;
        },
      };
    }
    close = close;
  }
  return { rate, inbox, connect, close, MongoClient };
});

vi.mock("@tanstack/react-start/server-only", () => ({}));
vi.mock("mongodb", () => ({ MongoClient: fake.MongoClient }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
  vi.clearAllMocks();
});

describe("suggestion server dependencies", () => {
  it("uses the private database and persists a validated submission", async () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("SUGGESTIONS_TRUSTED_PROXY", "vercel");
    vi.stubEnv("SUGGESTIONS_RATE_LIMIT_SECRET", "a".repeat(32));
    vi.stubEnv("SUGGESTIONS_MONGODB_URI", "mongodb://private.example.test");
    vi.stubEnv("SUGGESTIONS_MONGODB_DB_NAME", "inbox");
    const { serverSuggestionDependencies } = await import(
      "../src/suggestions/suggestion-server"
    );
    const { handleSuggestionSubmission } = await import(
      "../src/suggestions/suggestion-handler"
    );
    const response = await handleSuggestionSubmission(
      serverSuggestionDependencies,
      new Request("https://coffee.example.test/api/suggestions", {
        method: "POST",
        headers: { "x-vercel-forwarded-for": "192.0.2.1" },
        body: JSON.stringify({
          name: "Example Coffee",
          details: "New cafe",
          email: "person@example.test",
        }),
      }),
    );
    expect(response.status).toBe(201);
    expect(fake.connect).toHaveBeenCalledOnce();
    expect(fake.rate.findOneAndUpdate).toHaveBeenCalledOnce();
    expect(fake.inbox.insertOne).toHaveBeenCalledOnce();
  });

  it("fails closed when the private database cannot connect", async () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("SUGGESTIONS_TRUSTED_PROXY", "vercel");
    vi.stubEnv("SUGGESTIONS_RATE_LIMIT_SECRET", "a".repeat(32));
    vi.stubEnv("SUGGESTIONS_MONGODB_URI", "mongodb://private.example.test");
    vi.stubEnv("SUGGESTIONS_MONGODB_DB_NAME", "inbox");
    fake.connect.mockRejectedValueOnce(new Error("secret"));
    const { serverSuggestionDependencies } = await import(
      "../src/suggestions/suggestion-server"
    );
    const { handleSuggestionSubmission } = await import(
      "../src/suggestions/suggestion-handler"
    );
    const response = await handleSuggestionSubmission(
      serverSuggestionDependencies,
      new Request("https://coffee.example.test/api/suggestions", {
        method: "POST",
        headers: { "x-vercel-forwarded-for": "192.0.2.1" },
        body: "{}",
      }),
    );
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("secret");
    expect(fake.close).toHaveBeenCalledOnce();
  });
});
