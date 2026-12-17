import { describe, expect, it } from "vitest";
import {
  classificationFingerprint,
  planClassificationCutover,
  prepareLocationConfirmation,
  prepareShopConfirmation,
  StaleClassificationError,
  suggestLocationFormat,
  suggestShopType,
} from "../src/classification/review";
import type { ShopLocation } from "../src/domain/location";
import type { Shop } from "../src/domain/shop";

const shop: Shop = {
  id: "shop-1",
  draft: { name: "New draft", type: "roaster", links: null, sources: null },
  published: { name: "Published name", links: null, sources: null },
};

const location: ShopLocation = {
  id: "location-1",
  shopId: "shop-1",
  draft: {
    regionId: "region-1",
    cityId: "city-1",
    neighborhoodId: null,
    type: "cafe",
    format: "mobile",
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

describe("classification cutover planning", () => {
  it("prepares a confirmed shop type without publishing other edits", () => {
    const result = prepareShopConfirmation(
      shop,
      "bakery",
      classificationFingerprint(shop),
    );
    expect(result.shop.draft.type).toBe("bakery");
    expect(result.shop.published).toEqual(shop.published);
    expect(result.review.fingerprint).toBe(
      classificationFingerprint(result.shop),
    );
  });

  it("rejects stale shops and invalid classification values", () => {
    expect(() => prepareShopConfirmation(shop, "cafe", "outdated")).toThrow(
      StaleClassificationError,
    );
    expect(() =>
      prepareShopConfirmation(shop, "mobile", classificationFingerprint(shop)),
    ).toThrow(RangeError);
    expect(() =>
      prepareLocationConfirmation(
        location,
        "cafe",
        classificationFingerprint(location),
      ),
    ).toThrow(RangeError);
  });

  it("prepares a confirmed location format only for an unchanged record", () => {
    const fingerprint = classificationFingerprint(location);
    const changed = {
      ...location,
      draft: { ...location.draft, cityId: "new-city" },
    };
    expect(() =>
      prepareLocationConfirmation(changed, "mobile", fingerprint),
    ).toThrow(StaleClassificationError);
    const result = prepareLocationConfirmation(location, "mobile", fingerprint);
    expect(result.location.draft.format).toBe("mobile");
    expect(result.location.published).toBeNull();
    expect(result.review.fingerprint).toBe(
      classificationFingerprint(result.location),
    );
  });

  it("suggests types without guessing conflicting or mobile-only shops", () => {
    expect(suggestShopType([location])).toBe("cafe");
    expect(suggestShopType([])).toBeNull();
    const mobileOnly = {
      ...location,
      draft: { ...location.draft, type: "mobile coffee" },
    } as const;
    expect(suggestShopType([mobileOnly])).toBeNull();
    const bakery = {
      ...location,
      draft: { ...location.draft, type: "bakery" },
    } as const;
    expect(suggestShopType([location, bakery])).toBeNull();
    const roaster = {
      ...location,
      draft: { ...location.draft, type: "coffee roaster" },
    } as const;
    expect(suggestShopType([roaster])).toBe("roaster");
  });

  it("suggests mobile format only where the legacy type provides evidence", () => {
    expect(suggestLocationFormat(location)).toBeNull();
    const mobile = {
      ...location,
      draft: { ...location.draft, type: "mobile coffee" },
    } as const;
    expect(suggestLocationFormat(mobile)).toBe("mobile");
  });

  it("copies only confirmed classifications to existing published snapshots", () => {
    const reviews = [
      {
        kind: "shop",
        id: shop.id,
        fingerprint: classificationFingerprint(shop),
      },
      {
        kind: "location",
        id: location.id,
        fingerprint: classificationFingerprint(location),
      },
    ] as const;
    const result = planClassificationCutover([shop], [location], reviews);
    expect(result.issues).toEqual([]);
    expect(result.shops[0].published).toEqual({
      ...shop.published,
      type: "roaster",
    });
    expect(result.shops[0].draft).toEqual(shop.draft);
    expect(result.locations[0].published).toBeNull();
  });

  it("blocks cutover if a record changed or is not reviewed", () => {
    const changed = { ...shop, draft: { ...shop.draft, name: "Changed" } };
    const reviews = [
      {
        kind: "shop",
        id: shop.id,
        fingerprint: classificationFingerprint(shop),
      },
    ] as const;
    const result = planClassificationCutover([changed], [location], reviews);
    expect(result.issues).toEqual([
      { kind: "shop", id: shop.id, reason: "stale" },
      { kind: "location", id: location.id, reason: "unreviewed" },
    ]);
    expect(result.shops).toEqual([]);
    expect(result.locations).toEqual([]);
  });

  it("blocks missing classifications even when the record was reviewed", () => {
    const unclassified: Shop = {
      ...shop,
      draft: { name: "Bean", links: null, sources: null },
    };
    const result = planClassificationCutover(
      [unclassified],
      [],
      [
        {
          kind: "shop",
          id: unclassified.id,
          fingerprint: classificationFingerprint(unclassified),
        },
      ],
    );
    expect(result.issues).toEqual([
      { kind: "shop", id: shop.id, reason: "invalid" },
    ]);
  });

  it("copies a location format without publishing other pending changes", () => {
    const published = { ...location.draft, type: "bakery" } as const;
    const record = {
      ...location,
      draft: { ...location.draft, cityId: "new-city" },
      published: { ...published, format: "brick-and-mortar" } as const,
    };
    const result = planClassificationCutover(
      [shop],
      [record],
      [
        {
          kind: "shop",
          id: shop.id,
          fingerprint: classificationFingerprint(shop),
        },
        {
          kind: "location",
          id: record.id,
          fingerprint: classificationFingerprint(record),
        },
      ],
    );
    expect(result.locations[0].published).toEqual({
      ...published,
      format: "mobile",
    });
  });

  it("rejects duplicate confirmations rather than choosing one", () => {
    const review = {
      kind: "shop",
      id: shop.id,
      fingerprint: classificationFingerprint(shop),
    } as const;
    expect(
      planClassificationCutover([shop], [], [review, review]).issues,
    ).toEqual([{ kind: "shop", id: shop.id, reason: "stale" }]);
  });

  it("rejects a reviewed location without a valid format", () => {
    const unclassified: ShopLocation = {
      ...location,
      draft: { ...location.draft, format: undefined },
    };
    const result = planClassificationCutover(
      [shop],
      [unclassified],
      [
        {
          kind: "shop",
          id: shop.id,
          fingerprint: classificationFingerprint(shop),
        },
        {
          kind: "location",
          id: unclassified.id,
          fingerprint: classificationFingerprint(unclassified),
        },
      ],
    );
    expect(result.issues).toEqual([
      { kind: "location", id: location.id, reason: "invalid" },
    ]);
  });

  it("blocks locations whose shop is missing", () => {
    const result = planClassificationCutover(
      [],
      [location],
      [
        {
          kind: "location",
          id: location.id,
          fingerprint: classificationFingerprint(location),
        },
      ],
    );
    expect(result.issues).toContainEqual({
      kind: "location",
      id: location.id,
      reason: "missing-shop",
    });
    expect(result.locations).toEqual([]);
  });

  it("blocks a cutover that would invalidate an existing published mobile marker", () => {
    const record: ShopLocation = JSON.parse(`{
        "id": "location-1", "shopId": "shop-1",
        "draft": {
          "regionId": "region-1", "cityId": "city-1", "neighborhoodId": null,
          "type": "mobile coffee", "format": "brick-and-mortar",
          "coordinates": {"latitude": 35.2, "longitude": -80.8},
          "address": null, "links": null, "hoursInfoUrl": null,
          "regularHours": null, "roasters": null, "coffeeOptions": null,
          "nonCoffeeDrinks": null, "food": null, "sources": null
        },
        "published": {
          "regionId": "region-1", "cityId": "city-1", "neighborhoodId": null,
          "type": "mobile coffee", "format": "mobile",
          "coordinates": {"latitude": 35.2, "longitude": -80.8},
          "mobileSpot": {
            "visible": true, "source": "Shop website", "verifiedOn": "2026-01-01",
            "verifiedCoordinates": {"latitude": 35.2, "longitude": -80.8}
          },
          "address": null, "links": null, "hoursInfoUrl": null,
          "regularHours": null, "roasters": null, "coffeeOptions": null,
          "nonCoffeeDrinks": null, "food": null, "sources": null
        }
      }`);
    const result = planClassificationCutover(
      [shop],
      [record],
      [
        {
          kind: "shop",
          id: shop.id,
          fingerprint: classificationFingerprint(shop),
        },
        {
          kind: "location",
          id: record.id,
          fingerprint: classificationFingerprint(record),
        },
      ],
    );
    expect(result.issues).toContainEqual({
      kind: "location",
      id: record.id,
      reason: "invalid",
    });
    expect(result.locations).toEqual([]);
  });
});
