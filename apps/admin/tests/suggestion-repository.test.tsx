import { describe, expect, it, vi } from "vitest";
import { createMongoSuggestionRepository } from "../src/suggestions/suggestion-repository";
import { ensureSuggestionIndex } from "../src/suggestions/suggestion-indexes";
import { PersistenceError } from "../src/persistence/errors";

const createdAt = new Date("2026-11-30T12:00:00Z");
const document = {
  _id: "suggestion-1",
  name: "Example Coffee",
  details: "A new cafe",
  email: "person@example.test",
  address: null,
  link: null,
  createdAt,
  reviewedAt: null,
  reviewedBy: null,
  retained: false,
  expiresAt: new Date("2026-12-30T12:00:00Z"),
};

function setup() {
  const collection = {
    find: vi.fn(() => ({ toArray: async () => [document] })),
    updateOne: vi.fn(async () => ({ matchedCount: 1 })),
    deleteOne: vi.fn(async () => ({ deletedCount: 1 })),
    createIndex: vi.fn(async () => "suggestion-expiry"),
  };
  return {
    collection,
    repository: createMongoSuggestionRepository(collection),
  };
}

describe("suggestion inbox repository", () => {
  it("lists private submissions without database identifiers", async () => {
    const { repository } = setup();
    expect(await repository.list()).toEqual([
      {
        id: document._id,
        name: document.name,
        details: document.details,
        email: document.email,
        address: null,
        link: null,
        createdAt: createdAt.toISOString(),
        reviewedAt: null,
        reviewedBy: null,
        retained: false,
      },
    ]);
  });

  it("records review metadata and retention changes without upserting", async () => {
    const { repository, collection } = setup();
    const now = new Date("2026-12-01T10:00:00Z");
    await repository.markReviewed("suggestion-1", "admin-1", now);
    expect(collection.updateOne).toHaveBeenLastCalledWith(
      { _id: "suggestion-1" },
      { $set: { reviewedAt: now, reviewedBy: "admin-1" } },
    );
    await repository.setRetained("suggestion-1", true);
    expect(collection.updateOne).toHaveBeenLastCalledWith(
      { _id: "suggestion-1" },
      { $set: { retained: true }, $unset: { expiresAt: "" } },
    );
    await repository.setRetained("suggestion-1", false);
    expect(collection.updateOne).toHaveBeenLastCalledWith(
      { _id: "suggestion-1" },
      [
        {
          $set: {
            retained: false,
            expiresAt: { $add: ["$createdAt", 30 * 24 * 60 * 60 * 1000] },
          },
        },
      ],
    );
  });

  it("deletes only the specified inbox entry and surfaces missing entries", async () => {
    const { collection, repository } = setup();
    await repository.delete("suggestion-1");
    expect(collection.deleteOne).toHaveBeenCalledWith({ _id: "suggestion-1" });
    collection.deleteOne.mockResolvedValueOnce({ deletedCount: 0 });
    await expect(repository.delete("missing")).rejects.toMatchObject({
      code: "not-found",
    });
    collection.updateOne.mockResolvedValueOnce({ matchedCount: 0 });
    await expect(repository.setRetained("missing", true)).rejects.toMatchObject(
      {
        code: "not-found",
      },
    );
  });

  it("configures TTL on the expiry date only", async () => {
    const { collection } = setup();
    await ensureSuggestionIndex(collection);
    expect(collection.createIndex).toHaveBeenCalledWith(
      { expiresAt: 1 },
      { expireAfterSeconds: 0, name: "suggestion-expiry" },
    );
  });

  it("fails safely for invalid stored data and database failures", async () => {
    const { collection, repository } = setup();
    collection.find.mockReturnValueOnce({
      toArray: async () => [{ ...document, retained: true }],
    });
    await expect(repository.list()).rejects.toBeInstanceOf(PersistenceError);
    collection.updateOne.mockRejectedValueOnce(
      new Error("secret driver detail"),
    );
    await expect(
      repository.markReviewed("suggestion-1", "admin-1", createdAt),
    ).rejects.toMatchObject({
      code: "unavailable",
      message: "Database operation failed.",
    });
  });
});
