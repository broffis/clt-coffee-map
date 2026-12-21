import { describe, expect, it, vi } from "vitest";
import { createMongoClassificationReviewStore } from "../src/classification/mongo";
import {
  classificationFingerprint,
  StaleClassificationError,
} from "../src/classification/review";

function setup() {
  const shop = {
    _id: "s1",
    draft: { name: "Bean", links: null, sources: null },
    published: null,
  };
  const location = {
    _id: "l1",
    shopId: "s1",
    draft: {
      regionId: "region-1",
      cityId: "city-1",
      neighborhoodId: null,
      type: "mobile coffee" as const,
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
    },
    published: null,
  };
  const shopUpdate = vi.fn(async () => ({ matchedCount: 1 }));
  const locationUpdate = vi.fn(async () => ({ matchedCount: 1 }));
  const reviewUpdate = vi.fn(async () => ({ matchedCount: 1 }));
  const session = {
    withTransaction: vi.fn(async (callback: () => Promise<void>) => callback()),
    endSession: vi.fn(async () => {}),
  };
  const collections = {
    shops: {
      find: () => ({ toArray: async () => [shop] }),
      findOne: async () => shop,
      updateOne: shopUpdate,
    },
    locations: {
      find: () => ({ toArray: async () => [location] }),
      findOne: async () => location,
      updateOne: locationUpdate,
    },
    classificationReviews: {
      find: () => ({ toArray: async () => [] }),
      updateOne: reviewUpdate,
    },
  };
  const client = {
    db: () => ({
      collection: (name: keyof typeof collections) => collections[name],
    }),
    startSession: () => session,
  };
  return {
    shop,
    location,
    shopUpdate,
    locationUpdate,
    reviewUpdate,
    session,
    store: createMongoClassificationReviewStore(client as never, "db"),
  };
}

describe("temporary classification review store", () => {
  it("loads both record kinds for review", async () => {
    const { store } = setup();
    const records = await store.list();
    expect(records.shops[0].id).toBe("s1");
    expect(records.locations[0].id).toBe("l1");
    expect(records.reviews).toEqual([]);
  });

  it("atomically confirms a shop without publishing unrelated changes", async () => {
    const { store, shop, shopUpdate, reviewUpdate, session } = setup();
    const record = {
      id: shop._id,
      draft: shop.draft,
      published: shop.published,
    };
    await store.confirm({
      kind: "shop",
      id: "s1",
      value: "cafe",
      fingerprint: classificationFingerprint(record),
      reviewerId: "editor",
    });
    expect(shopUpdate).toHaveBeenCalledWith(
      { _id: "s1" },
      { $set: { "draft.type": "cafe" } },
      { session },
    );
    expect(reviewUpdate).toHaveBeenCalledWith(
      { _id: "shop:s1" },
      {
        $set: {
          kind: "shop",
          id: "s1",
          fingerprint: classificationFingerprint({
            ...record,
            draft: { ...record.draft, type: "cafe" },
          }),
          reviewerId: "editor",
        },
      },
      { session, upsert: true },
    );
    expect(session.withTransaction).toHaveBeenCalledOnce();
    expect(session.endSession).toHaveBeenCalledOnce();
  });

  it("confirms location format and rejects stale review without writes", async () => {
    const { store, location, locationUpdate, reviewUpdate, session } = setup();
    const record = {
      id: location._id,
      shopId: location.shopId,
      draft: location.draft,
      published: location.published,
    };
    const input = {
      kind: "location" as const,
      id: "l1",
      value: "mobile" as const,
      fingerprint: classificationFingerprint(record),
      reviewerId: "editor",
    };
    await expect(
      store.confirm({ ...input, fingerprint: "a".repeat(64) }),
    ).rejects.toBeInstanceOf(StaleClassificationError);
    expect(locationUpdate).not.toHaveBeenCalled();
    expect(reviewUpdate).not.toHaveBeenCalled();
    await store.confirm(input);
    expect(locationUpdate).toHaveBeenCalledWith(
      { _id: "l1" },
      { $set: { "draft.format": "mobile" } },
      { session },
    );
  });

  it("rejects a missing match and does not store a confirmation", async () => {
    const { store, shop, shopUpdate, reviewUpdate, session } = setup();
    shopUpdate.mockResolvedValueOnce({ matchedCount: 0 });
    await expect(
      store.confirm({
        kind: "shop",
        id: "s1",
        value: "cafe",
        fingerprint: classificationFingerprint({
          id: shop._id,
          draft: shop.draft,
          published: shop.published,
        }),
        reviewerId: "editor",
      }),
    ).rejects.toBeInstanceOf(StaleClassificationError);
    expect(reviewUpdate).not.toHaveBeenCalled();
    expect(session.endSession).toHaveBeenCalledOnce();
  });

  it("does not expose driver errors when a transaction fails", async () => {
    const { store, shop, reviewUpdate } = setup();
    reviewUpdate.mockRejectedValueOnce(new Error("private connection detail"));
    await expect(
      store.confirm({
        kind: "shop",
        id: "s1",
        value: "cafe",
        fingerprint: classificationFingerprint({
          id: shop._id,
          draft: shop.draft,
          published: shop.published,
        }),
        reviewerId: "editor",
      }),
    ).rejects.toThrow("Classification review could not be saved.");
  });
});
