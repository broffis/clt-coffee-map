import { describe, expect, it, vi } from "vitest";
import {
  createMongoSuggestionStorage,
  identifySuggestionClient,
} from "../src/suggestions/suggestion-mongo";
import { SubmissionUnavailable } from "../src/suggestions/suggestion-handler";

const now = new Date("2026-11-30T12:00:00Z");
const ttl = [{ key: { expiresAt: 1 }, expireAfterSeconds: 0 }];

function setup() {
  let count = 0;
  const rate = {
    indexes: vi.fn(async () => ttl),
    findOneAndUpdate: vi.fn(
      async (_filter: unknown, _update: unknown, _options: unknown) => ({
        _id: "pseudonym",
        attempts: Array.from({ length: Math.min(++count, 6) }, () => now),
        expiresAt: new Date(now.getTime() + 3600000),
      }),
    ),
  };
  const inbox = {
    indexes: vi.fn(async () => ttl),
    insertOne: vi.fn(async () => ({ acknowledged: true })),
  };
  return { rate, inbox, storage: createMongoSuggestionStorage(rate, inbox) };
}

describe("suggestion rate limiting and storage", () => {
  it("uses an atomic, bounded rolling window and rejects the sixth attempt", async () => {
    const { rate, storage } = setup();
    for (let i = 0; i < 5; i++) {
      expect(await storage.limit("pseudonym", now)).toBe(true);
    }
    expect(await storage.limit("pseudonym", now)).toBe(false);
    expect(rate.findOneAndUpdate).toHaveBeenCalledTimes(6);
    expect(rate.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: "pseudonym" },
      expect.arrayContaining([
        expect.objectContaining({ $set: expect.any(Object) }),
      ]),
      {
        upsert: true,
        returnDocument: "after",
        writeConcern: { w: "majority" },
      },
    );
    const pipeline = rate.findOneAndUpdate.mock.calls[0]?.[1];
    expect(JSON.stringify(pipeline)).toContain('"$slice"');
    expect(JSON.stringify(pipeline)).toContain('"$filter"');
  });

  it("requires both unfiltered TTL indexes and fails closed on storage errors", async () => {
    const { rate, inbox, storage } = setup();
    inbox.indexes.mockResolvedValueOnce([]);
    await expect(storage.limit("pseudonym", now)).rejects.toBeInstanceOf(
      SubmissionUnavailable,
    );
    expect(rate.findOneAndUpdate).not.toHaveBeenCalled();
    rate.findOneAndUpdate.mockRejectedValueOnce(new Error("secret"));
    await expect(storage.limit("pseudonym", now)).rejects.toMatchObject({
      message: "Suggestion submission is unavailable.",
    });
  });

  it("requires the inbox TTL index immediately before inserting", async () => {
    const { inbox, storage } = setup();
    const document = {
      _id: "s1",
      name: "Coffee",
      details: "New cafe",
      email: "person@example.test",
      address: null,
      link: null,
      createdAt: now,
      reviewedAt: null,
      reviewedBy: null,
      retained: false,
      expiresAt: new Date("2026-12-30T12:00:00Z"),
    };
    inbox.indexes.mockResolvedValueOnce([]);
    await expect(storage.save(document)).rejects.toBeInstanceOf(
      SubmissionUnavailable,
    );
    expect(inbox.insertOne).not.toHaveBeenCalled();
    await storage.save(document);
    expect(inbox.insertOne).toHaveBeenCalledWith(document, {
      writeConcern: { w: "majority" },
    });
    inbox.insertOne.mockResolvedValueOnce({ acknowledged: false });
    await expect(storage.save(document)).rejects.toBeInstanceOf(
      SubmissionUnavailable,
    );
  });
});

describe("trusted client identity", () => {
  const env = {
    VERCEL: "1",
    SUGGESTIONS_TRUSTED_PROXY: "vercel",
    SUGGESTIONS_RATE_LIMIT_SECRET: "a".repeat(32),
  };
  const request = (ip: string) =>
    new Request("https://example.test", {
      headers: { "x-vercel-forwarded-for": ip },
    });

  it("uses a keyed pseudonym rather than storing the client IP", () => {
    const id = identifySuggestionClient(request("192.0.2.1"), env);
    expect(id).toMatch(/^[a-f0-9]{64}$/);
    expect(id).not.toContain("192.0.2.1");
    expect(identifySuggestionClient(request("192.0.2.1"), env)).toBe(id);
    expect(identifySuggestionClient(request("192.0.2.2"), env)).not.toBe(id);
  });

  it("rejects untrusted environments, malformed IPs and missing secrets", () => {
    expect(() =>
      identifySuggestionClient(request("192.0.2.1"), { ...env, VERCEL: "" }),
    ).toThrow(SubmissionUnavailable);
    expect(() =>
      identifySuggestionClient(request("192.0.2.1, 192.0.2.2"), env),
    ).toThrow(SubmissionUnavailable);
    expect(() =>
      identifySuggestionClient(request("192.0.2.1"), {
        ...env,
        SUGGESTIONS_RATE_LIMIT_SECRET: "",
      }),
    ).toThrow(SubmissionUnavailable);
  });
});
