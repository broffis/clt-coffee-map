import { describe, expect, it } from "vitest";
import {
  publishLocationDetails,
  type ShopLocation,
  validateCoordinates,
  validateLocationFormat,
} from "../src/domain/location";

describe("location details", () => {
  it("accepts only fixed and mobile location formats", () => {
    expect(() => validateLocationFormat("brick-and-mortar")).not.toThrow();
    expect(() => validateLocationFormat("mobile")).not.toThrow();
    expect(() => validateLocationFormat("cafe")).toThrow(RangeError);
    expect(() => validateLocationFormat(undefined)).toThrow(RangeError);
  });

  it("publishes a reviewed format without changing the prior snapshot", () => {
    const details = {
      regionId: "region-1",
      cityId: "city-1",
      neighborhoodId: null,
      type: "mobile coffee",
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
    } as const;
    const location: ShopLocation = {
      id: "location-1",
      shopId: "shop-1",
      draft: { ...details, format: "mobile" },
      published: { ...details, format: "brick-and-mortar" },
    };

    expect(publishLocationDetails(location).published?.format).toBe("mobile");
    expect(location.published?.format).toBe("brick-and-mortar");
  });

  it("rejects an invalid stored format without changing the snapshot", () => {
    const location: ShopLocation = JSON.parse(`{
      "id": "location-1",
      "shopId": "shop-1",
      "draft": {
        "regionId": "region-1", "cityId": "city-1", "neighborhoodId": null,
        "type": "cafe", "format": "cafe", "coordinates": null, "address": null,
        "links": null, "hoursInfoUrl": null, "regularHours": null,
        "roasters": null, "coffeeOptions": null, "nonCoffeeDrinks": null,
        "food": null, "sources": null
      },
      "published": null
    }`);

    expect(() => publishLocationDetails(location)).toThrow(RangeError);
    expect(location.published).toBeNull();
  });

  it("requires coordinates for a visible verified mobile spot", () => {
    const location: ShopLocation = JSON.parse(`{
      "id": "location-1", "shopId": "shop-1",
      "draft": {
        "regionId": "region-1", "cityId": "city-1", "neighborhoodId": null,
        "type": "mobile coffee", "format": "mobile", "coordinates": null,
        "mobileSpot": {"visible": true, "source": "Shop website", "verifiedOn": "2026-01-01"},
        "address": null, "links": null, "hoursInfoUrl": null,
        "regularHours": null, "roasters": null, "coffeeOptions": null,
        "nonCoffeeDrinks": null, "food": null, "sources": null
      },
      "published": null
    }`);

    expect(() => publishLocationDetails(location)).toThrow(RangeError);
    expect(location.published).toBeNull();
  });

  it("rejects a visible mobile spot when its verified coordinates are stale", () => {
    const location: ShopLocation = JSON.parse(`{
      "id": "location-1", "shopId": "shop-1",
      "draft": {
        "regionId": "region-1", "cityId": "city-1", "neighborhoodId": null,
        "type": "mobile coffee", "format": "mobile",
        "coordinates": {"latitude": 35.2, "longitude": -80.8},
        "mobileSpot": {
          "visible": true, "source": "Shop website", "verifiedOn": "2026-01-01",
          "verifiedCoordinates": {"latitude": 35.3, "longitude": -80.8}
        },
        "address": null, "links": null, "hoursInfoUrl": null,
        "regularHours": null, "roasters": null, "coffeeOptions": null,
        "nonCoffeeDrinks": null, "food": null, "sources": null
      },
      "published": null
    }`);

    expect(() => publishLocationDetails(location)).toThrow(RangeError);
  });

  it("publishes verified mobile spot evidence without sharing mutable objects", () => {
    const location: ShopLocation = JSON.parse(`{
      "id": "location-1", "shopId": "shop-1",
      "draft": {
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
      },
      "published": null
    }`);

    const result = publishLocationDetails(location);
    expect(result.published?.mobileSpot).toEqual(location.draft.mobileSpot);
    expect(result.published?.mobileSpot).not.toBe(location.draft.mobileSpot);
    expect(result.published?.mobileSpot?.verifiedCoordinates).not.toBe(
      location.draft.mobileSpot?.verifiedCoordinates,
    );
  });

  it("allows a hidden mobile marker to retain its verification and coordinates", () => {
    const location: ShopLocation = JSON.parse(`{
      "id": "location-1", "shopId": "shop-1",
      "draft": {
        "regionId": "region-1", "cityId": "city-1", "neighborhoodId": null,
        "type": "mobile coffee", "format": "mobile",
        "coordinates": {"latitude": 35.2, "longitude": -80.8},
        "mobileSpot": {
          "visible": false, "source": "Shop website", "verifiedOn": "2026-01-01",
          "verifiedCoordinates": {"latitude": 35.2, "longitude": -80.8}
        },
        "address": null, "links": null, "hoursInfoUrl": null,
        "regularHours": null, "roasters": null, "coffeeOptions": null,
        "nonCoffeeDrinks": null, "food": null, "sources": null
      },
      "published": null
    }`);

    const result = publishLocationDetails(location);
    expect(result.published?.mobileSpot?.visible).toBe(false);
    expect(result.published?.coordinates).toEqual(location.draft.coordinates);
  });

  it("publishes a separate snapshot without changing the existing location", () => {
    const coordinates = { latitude: 35.2, longitude: -80.8 };
    const roasters = ["Roaster"];
    const locationLink = { label: "Menu", url: "https://example.com/old" };
    const links = { website: null, other: [locationLink] };
    const address = {
      streetLine1: "123 Main Street",
      streetLine2: null,
      postalCode: "28202",
    };
    const location: ShopLocation = {
      id: "location-1",
      shopId: "shop-1",
      draft: {
        regionId: "region-1",
        cityId: "city-1",
        neighborhoodId: null,
        type: "cafe",
        coordinates,
        address,
        links,
        hoursInfoUrl: null,
        regularHours: null,
        roasters,
        coffeeOptions: ["espresso"],
        nonCoffeeDrinks: true,
        food: ["baked goods"],
        sources: null,
      },
      published: null,
    };

    const result = publishLocationDetails(location);
    coordinates.latitude = 36;
    roasters.push("Another roaster");
    address.streetLine1 = "456 Main Street";
    locationLink.url = "https://example.com/new";

    expect(result.published).toEqual({
      ...location.draft,
      coordinates: { latitude: 35.2, longitude: -80.8 },
      address: {
        streetLine1: "123 Main Street",
        streetLine2: null,
        postalCode: "28202",
      },
      links: {
        website: null,
        other: [{ label: "Menu", url: "https://example.com/old" }],
      },
      roasters: ["Roaster"],
    });
    expect(result.published?.coffeeOptions).not.toBe(
      location.draft.coffeeOptions,
    );
    expect(result.published?.food).not.toBe(location.draft.food);
    expect(location.published).toBeNull();
  });

  it("preserves unknown fields when republishing", () => {
    const location: ShopLocation = {
      id: "location-1",
      shopId: "shop-1",
      draft: {
        regionId: "region-1",
        cityId: "city-1",
        neighborhoodId: null,
        type: "mobile coffee",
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
      published: {
        regionId: "region-1",
        cityId: "city-1",
        neighborhoodId: null,
        type: "cafe",
        coordinates: { latitude: 35.2, longitude: -80.8 },
        address: null,
        links: null,
        hoursInfoUrl: null,
        regularHours: null,
        roasters: [],
        coffeeOptions: [],
        nonCoffeeDrinks: false,
        food: [],
        sources: null,
      },
    };

    expect(publishLocationDetails(location).published).toEqual(location.draft);
    expect(location.published?.type).toBe("cafe");
  });

  it("rejects invalid coordinates instead of replacing published details", () => {
    const location: ShopLocation = {
      id: "location-1",
      shopId: "shop-1",
      draft: {
        regionId: "region-1",
        cityId: "city-1",
        neighborhoodId: null,
        type: "cafe",
        coordinates: { latitude: 91, longitude: 0 },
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

    expect(() => publishLocationDetails(location)).toThrow(RangeError);
    expect(location.published).toBeNull();
  });
});

describe("location coordinates", () => {
  it("accepts missing coordinates and valid geographic limits", () => {
    expect(() => validateCoordinates(null)).not.toThrow();
    expect(() =>
      validateCoordinates({ latitude: 90, longitude: -180 }),
    ).not.toThrow();
    expect(() =>
      validateCoordinates({ latitude: -90, longitude: 180 }),
    ).not.toThrow();
  });

  it.each([
    { latitude: 91, longitude: 0 },
    { latitude: -91, longitude: 0 },
    { latitude: 0, longitude: 181 },
    { latitude: 0, longitude: -181 },
    { latitude: Number.NaN, longitude: 0 },
    { latitude: 0, longitude: Number.POSITIVE_INFINITY },
  ])("rejects invalid coordinates: $latitude, $longitude", (coordinates) => {
    expect(() => validateCoordinates(coordinates)).toThrow(RangeError);
  });
});
