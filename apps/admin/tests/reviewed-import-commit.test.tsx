import { describe, expect, it, vi } from "vitest";
import { commitReviewedBatch } from "../src/imports/reviewed-import-commit";

describe("initial import commit", () => {
  it("reserves the import and writes both collections in one transaction", async () => {
    const tx = {
      reserve: vi.fn().mockResolvedValue(undefined),
      countShops: vi.fn().mockResolvedValue(0),
      countLocations: vi.fn().mockResolvedValue(0),
      insertShops: vi.fn().mockResolvedValue(undefined),
      insertLocations: vi.fn().mockResolvedValue(undefined),
    };
    const store = { transaction: vi.fn(async (run) => run(tx)) };
    const shops = [
      {
        id: "shop",
        draft: { name: "Shop", links: null, sources: null },
        published: null,
      },
    ] as const;
    const locations = [] as const;
    await commitReviewedBatch(store, shops, locations);
    expect(store.transaction).toHaveBeenCalledOnce();
    expect(tx.reserve).toHaveBeenCalledOnce();
    expect(tx.insertShops).toHaveBeenCalledWith(shops);
    expect(tx.insertLocations).toHaveBeenCalledWith(locations);
  });

  it("does not insert if the database is not empty", async () => {
    const tx = {
      reserve: vi.fn().mockResolvedValue(undefined),
      countShops: vi.fn().mockResolvedValue(1),
      countLocations: vi.fn().mockResolvedValue(0),
      insertShops: vi.fn(),
      insertLocations: vi.fn(),
    };
    await expect(
      commitReviewedBatch({ transaction: async (run) => run(tx) }, [], []),
    ).rejects.toThrow("Import requires an empty shop database.");
    expect(tx.insertShops).not.toHaveBeenCalled();
    expect(tx.insertLocations).not.toHaveBeenCalled();
  });

  it("rejects orphaned locations even if there are no shops", async () => {
    const tx = {
      reserve: vi.fn(),
      countShops: vi.fn().mockResolvedValue(0),
      countLocations: vi.fn().mockResolvedValue(1),
      insertShops: vi.fn(),
      insertLocations: vi.fn(),
    };
    await expect(
      commitReviewedBatch({ transaction: async (run) => run(tx) }, [], []),
    ).rejects.toThrow("Import requires an empty shop database.");
    expect(tx.insertShops).not.toHaveBeenCalled();
  });
});
