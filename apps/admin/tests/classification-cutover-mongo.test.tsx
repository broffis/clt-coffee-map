import { describe, expect, it, vi } from "vitest";
import { StaleClassificationPreviewError } from "../src/classification/cutover";
import { createMongoClassificationCutoverStore } from "../src/classification/cutover-mongo";
import { classificationFingerprint } from "../src/classification/review";

function setup(reviewOverride?: readonly object[], unpublished = false) {
  const shop = {
    _id: "s1",
    draft: {
      name: "Bean",
      type: "cafe" as const,
      links: null,
      sources: null,
    },
    published: unpublished
      ? null
      : {
          name: "Bean",
          type: "roaster" as const,
          links: null,
          sources: null,
        },
  };
  const location = {
    _id: "l1",
    shopId: "s1",
    draft: {
      regionId: "region-1",
      cityId: "city-1",
      neighborhoodId: null,
      type: "cafe" as const,
      format: "brick-and-mortar" as const,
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
    published: unpublished
      ? null
      : {
          regionId: "region-1",
          cityId: "city-1",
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
        },
  };
  const shopReview = {
    kind: "shop",
    id: "s1",
    fingerprint: classificationFingerprint({
      id: "s1",
      draft: shop.draft,
      published: shop.published,
    }),
  };
  const locationReview = {
    kind: "location",
    id: "l1",
    fingerprint: classificationFingerprint({
      id: "l1",
      shopId: "s1",
      draft: location.draft,
      published: location.published,
    }),
  };
  const shopUpdate = vi.fn(async () => ({ matchedCount: 1 }));
  const locationUpdate = vi.fn(async () => ({ matchedCount: 1 }));
  const session = {
    withTransaction: vi.fn(async (callback: () => Promise<void>) => callback()),
    endSession: vi.fn(async () => {}),
  };
  const collections = {
    shops: {
      find: () => ({ toArray: async () => [shop] }),
      bulkWrite: shopUpdate,
    },
    locations: {
      find: () => ({ toArray: async () => [location] }),
      bulkWrite: locationUpdate,
    },
    classificationReviews: {
      find: () => ({
        toArray: async () => reviewOverride ?? [shopReview, locationReview],
      }),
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
    session,
    store: createMongoClassificationCutoverStore(client as never, "db"),
  };
}

describe("temporary classification cutover store", () => {
  it("previews only confirmed classification changes", async () => {
    const { store } = setup();
    const preview = await store.preview();
    expect(preview.issues).toEqual([]);
    expect(preview.token).toMatch(/^[a-f0-9]{64}$/);
  });

  it("applies shop and location classifications transactionally", async () => {
    const { store, shopUpdate, locationUpdate, session } = setup();
    const preview = await store.preview();
    const result = await store.apply(preview.token);
    expect(result.issues).toEqual([]);
    expect(shopUpdate).toHaveBeenCalledOnce();
    expect(locationUpdate).toHaveBeenCalledOnce();
    expect(shopUpdate).toHaveBeenCalledWith(
      [
        {
          updateOne: {
            filter: { _id: "s1" },
            update: { $set: { "published.type": "cafe" } },
          },
        },
      ],
      { session },
    );
    expect(locationUpdate).toHaveBeenCalledWith(
      [
        {
          updateOne: {
            filter: { _id: "l1" },
            update: { $set: { "published.format": "brick-and-mortar" } },
          },
        },
      ],
      { session },
    );
    expect(session.withTransaction).toHaveBeenCalledOnce();
    expect(session.endSession).toHaveBeenCalledOnce();
  });

  it("rejects a changed preview and makes no writes", async () => {
    const { store, shop, shopUpdate, locationUpdate } = setup();
    const preview = await store.preview();
    shop.draft.name = "Changed";
    await expect(store.apply(preview.token)).rejects.toBeInstanceOf(
      StaleClassificationPreviewError,
    );
    expect(shopUpdate).not.toHaveBeenCalled();
    expect(locationUpdate).not.toHaveBeenCalled();
  });

  it("makes no writes while classifications are unreviewed", async () => {
    const { store, shopUpdate, locationUpdate } = setup([]);
    const preview = await store.preview();
    const result = await store.apply(preview.token);
    expect(result.issues).toHaveLength(2);
    expect(shopUpdate).not.toHaveBeenCalled();
    expect(locationUpdate).not.toHaveBeenCalled();
  });

  it("leaves unpublished records unpublished without empty bulk writes", async () => {
    const { store, shopUpdate, locationUpdate } = setup(undefined, true);
    const preview = await store.preview();
    const result = await store.apply(preview.token);
    expect(result.issues).toEqual([]);
    expect(result.shops[0].published).toBeNull();
    expect(result.locations[0].published).toBeNull();
    expect(shopUpdate).not.toHaveBeenCalled();
    expect(locationUpdate).not.toHaveBeenCalled();
  });

  it("aborts when a published record no longer matches", async () => {
    const { store, shopUpdate, locationUpdate, session } = setup();
    const preview = await store.preview();
    shopUpdate.mockResolvedValueOnce({ matchedCount: 0 });
    await expect(store.apply(preview.token)).rejects.toBeInstanceOf(
      StaleClassificationPreviewError,
    );
    expect(locationUpdate).not.toHaveBeenCalled();
    expect(session.endSession).toHaveBeenCalledOnce();
  });

  it("sanitizes transaction failures and closes the session", async () => {
    const { store, shopUpdate, session } = setup();
    const preview = await store.preview();
    shopUpdate.mockRejectedValueOnce(new Error("private driver detail"));
    await expect(store.apply(preview.token)).rejects.toThrow(
      "Classification cutover transaction could not be confirmed.",
    );
    expect(session.endSession).toHaveBeenCalledOnce();
  });
});
