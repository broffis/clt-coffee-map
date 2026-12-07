import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  reserve: vi.fn(),
  countShops: vi.fn(),
  countLocations: vi.fn(),
  insertShops: vi.fn(),
  insertLocations: vi.fn(),
  endSession: vi.fn(),
  withTransaction: vi.fn(),
}));

vi.mock("mongodb", () => ({
  MongoClient: class {
    startSession() {
      return {
        withTransaction: mocks.withTransaction,
        endSession: mocks.endSession,
      };
    }
    db() {
      return {
        collection(name: string) {
          if (name === "importBatches") return { insertOne: mocks.reserve };
          if (name === "shops") {
            return {
              countDocuments: mocks.countShops,
              insertMany: mocks.insertShops,
            };
          }
          return {
            countDocuments: mocks.countLocations,
            insertMany: mocks.insertLocations,
          };
        },
      };
    }
  },
}));

import { MongoClient } from "mongodb";
import { commitReviewedBatch } from "../src/imports/reviewed-import-commit";
import { createMongoImportStore } from "../src/imports/reviewed-import-mongo";

describe("MongoDB import transaction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.withTransaction.mockImplementation(async (run) => run());
    mocks.countShops.mockResolvedValue(0);
    mocks.countLocations.mockResolvedValue(0);
  });

  it("uses one MongoDB session to reserve and insert the batch", async () => {
    const client = new MongoClient("mongodb://localhost");
    const store = createMongoImportStore(client, "database");
    await commitReviewedBatch(
      store,
      [
        {
          id: "shop",
          draft: { name: "Shop", links: null, sources: null },
          published: null,
        },
      ],
      [],
    );
    expect(mocks.withTransaction).toHaveBeenCalledOnce();
    expect(mocks.reserve).toHaveBeenCalledOnce();
    expect(mocks.insertShops).toHaveBeenCalledOnce();
    expect(mocks.endSession).toHaveBeenCalledOnce();
  });

  it("writes locations in the same transaction as their shops", async () => {
    const store = createMongoImportStore(
      new MongoClient("mongodb://localhost"),
      "database",
    );
    const draft = { name: "Shop", links: null, sources: null };
    const locationDraft = {
      regionId: "region",
      cityId: "city",
      neighborhoodId: null,
      type: "cafe" as const,
      coordinates: null,
      address: null,
      links: null,
      hoursInfoUrl: null,
      regularHours: null,
      roasters: null,
      coffeeOptions: null,
      nonCoffeeDrinks: null,
      food: null,
      sources: null,
    };
    await commitReviewedBatch(
      store,
      [{ id: "shop", draft, published: null }],
      [
        {
          id: "location",
          shopId: "shop",
          draft: locationDraft,
          published: null,
        },
      ],
    );
    expect(mocks.insertLocations).toHaveBeenCalledWith(
      [
        {
          _id: "location",
          shopId: "shop",
          draft: locationDraft,
          published: null,
        },
      ],
      expect.objectContaining({ session: expect.any(Object) }),
    );
    expect(mocks.insertLocations.mock.calls[0][1].session).toBe(
      mocks.insertShops.mock.calls[0][1].session,
    );
  });

  it("reports a duplicate reservation as a conflict without leaking driver errors", async () => {
    mocks.reserve.mockRejectedValue({
      code: 11000,
      message: "private details",
    });
    const store = createMongoImportStore(
      new MongoClient("mongodb://localhost"),
      "database",
    );
    await expect(commitReviewedBatch(store, [], [])).rejects.toMatchObject({
      code: "conflict",
    });
    expect(mocks.endSession).toHaveBeenCalledOnce();
  });

  it("surfaces transaction failures without leaking connection details", async () => {
    mocks.reserve.mockRejectedValue(new Error("sensitive connection details"));
    const store = createMongoImportStore(
      new MongoClient("mongodb://localhost"),
      "database",
    );
    await expect(commitReviewedBatch(store, [], [])).rejects.toMatchObject({
      code: "unavailable",
      message: "Import transaction failed.",
    });
    expect(mocks.endSession).toHaveBeenCalledOnce();
  });
});
