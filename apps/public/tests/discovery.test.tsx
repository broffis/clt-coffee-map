import { describe, expect, it, vi } from "vitest";
import {
  createDiscoveryShops,
  filterDiscoveryShops,
  formatLocation,
  getNeighborhoods,
  mapLocations,
} from "../src/discovery";

const shops = createDiscoveryShops([
  {
    id: "shop-1",
    details: { name: "Uptown Coffee" },
    locations: [
      {
        id: "location-1",
        shopId: "shop-1",
        details: {
          neighborhoodId: "Uptown",
          type: "cafe",
          coordinates: { latitude: 35.2271, longitude: -80.8431 },
          address: {
            streetLine1: "100 Main Street",
            streetLine2: null,
            postalCode: "28202",
          },
        },
      },
    ],
  },
  {
    id: "shop-2",
    details: { name: "Mobile Beans" },
    locations: [
      {
        id: "location-2",
        shopId: "shop-2",
        details: { type: "mobile coffee" },
      },
    ],
  },
]);

describe("discovery model", () => {
  it("filters by shop name and location metadata", () => {
    expect(
      filterDiscoveryShops(shops, {
        search: "uptown",
        neighborhoodId: "",
        type: "",
        mapBounds: null,
      }).map((shop) => shop.id),
    ).toEqual(["shop-1"]);
    expect(
      filterDiscoveryShops(shops, {
        search: "",
        neighborhoodId: "Uptown",
        type: "",
        mapBounds: null,
      })[0]?.locations.map((location) => location.id),
    ).toEqual(["location-1"]);
  });

  it("keeps list-only mobile shops out of map locations", () => {
    expect(mapLocations(shops).map((location) => location.shopId)).toEqual([
      "shop-1",
    ]);
  });

  it("keeps mobile locations in the list while mapping only visible verified spots", () => {
    const mobile = createDiscoveryShops([
      {
        id: "shop",
        details: { name: "Mobile" },
        locations: [
          {
            id: "visible",
            shopId: "shop",
            details: {
              format: "mobile",
              mapVisible: true,
              coordinates: [35.2, -80.8],
            },
          },
          {
            id: "hidden",
            shopId: "shop",
            details: {
              format: "mobile",
              mapVisible: false,
              coordinates: [35.2, -80.8],
            },
          },
          {
            id: "unverified",
            shopId: "shop",
            details: { format: "mobile", coordinates: [35.2, -80.8] },
          },
          {
            id: "no-spot",
            shopId: "shop",
            details: { format: "mobile", mapVisible: true },
          },
        ],
      },
    ]);
    const filters = {
      search: "",
      neighborhoodId: "",
      type: "",
      mapBounds: null,
    };
    expect(
      filterDiscoveryShops(mobile, filters)[0].locations.map(
        (location) => location.id,
      ),
    ).toEqual(["visible", "hidden", "unverified", "no-spot"]);
    expect(mapLocations(mobile).map((location) => location.id)).toEqual([
      "visible",
    ]);
    expect(
      filterDiscoveryShops(mobile, {
        ...filters,
        mapBounds: { north: 36, south: 35, east: -80, west: -81 },
      })[0].locations.map((location) => location.id),
    ).toEqual(["visible"]);
  });

  it("uses the selected logo for filtered map locations, falling back to the first photo", () => {
    vi.stubEnv("VITE_PUBLIC_PHOTO_BASE_URL", "https://photos.example.test");
    try {
      const input = {
        id: "shop-1",
        details: {
          name: "Uptown Coffee",
          logoPhotoId: "p2",
          photos: [
            {
              id: "p1",
              alt: "Counter",
              variants: [
                { width: 480, height: 320, key: "photos/p1/480.webp" },
              ],
            },
            {
              id: "p2",
              alt: "Logo",
              variants: [
                { width: 480, height: 320, key: "photos/p2/480.webp" },
              ],
            },
          ],
        },
        locations: [
          {
            id: "location-1",
            shopId: "shop-1",
            details: { type: "cafe", coordinates: [35.2, -80.8] },
          },
          {
            id: "location-2",
            shopId: "shop-1",
            details: { type: "bakery", coordinates: [35.3, -80.9] },
          },
        ],
      };
      const filtered = filterDiscoveryShops(createDiscoveryShops([input]), {
        search: "",
        neighborhoodId: "",
        type: "bakery",
        mapBounds: null,
      });
      expect(mapLocations(filtered)).toMatchObject([
        { id: "location-2", photo: { alt: "Logo" } },
      ]);
      const fallback = createDiscoveryShops([
        { ...input, details: { ...input.details, logoPhotoId: "missing" } },
      ]);
      expect(mapLocations(fallback)[0]).toMatchObject({
        photo: { alt: "Counter" },
      });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("supports type, neighborhood, and map-area filtering", () => {
    expect(getNeighborhoods(shops)).toEqual(["Uptown"]);
    expect(
      filterDiscoveryShops(shops, {
        search: "",
        neighborhoodId: "Uptown",
        type: "cafe",
        mapBounds: {
          north: 36,
          south: 35,
          east: -80,
          west: -81,
        },
      }),
    ).toHaveLength(1);
    expect(
      filterDiscoveryShops(shops, {
        search: "",
        neighborhoodId: "",
        type: "",
        mapBounds: {
          north: 35,
          south: 34,
          east: -80,
          west: -81,
        },
      }),
    ).toHaveLength(0);
  });

  it("combines multi-select shop types and location formats without mismatching map and list", () => {
    const classified = createDiscoveryShops([
      {
        id: "roaster",
        details: { name: "Roaster", type: "roaster" },
        locations: [
          {
            id: "roaster-fixed",
            shopId: "roaster",
            details: { format: "brick-and-mortar", coordinates: [35.2, -80.8] },
          },
          {
            id: "roaster-mobile",
            shopId: "roaster",
            details: {
              format: "mobile",
              mapVisible: true,
              coordinates: [35.2, -80.8],
            },
          },
          {
            id: "roaster-list-only",
            shopId: "roaster",
            details: { format: "mobile" },
          },
        ],
      },
      {
        id: "bakery",
        details: { name: "Bakery", type: "bakery" },
        locations: [
          {
            id: "bakery-mobile",
            shopId: "bakery",
            details: {
              format: "mobile",
              mapVisible: true,
              coordinates: [35.2, -80.8],
            },
          },
        ],
      },
      {
        id: "cafe",
        details: { name: "Cafe", type: "cafe" },
        locations: [
          {
            id: "cafe-mobile",
            shopId: "cafe",
            details: {
              format: "mobile",
              mapVisible: true,
              coordinates: [35.2, -80.8],
            },
          },
        ],
      },
    ]);
    const filtered = filterDiscoveryShops(classified, {
      search: "",
      neighborhoodId: "",
      type: "",
      mapBounds: null,
      shopTypes: ["roaster", "bakery"],
      locationFormats: ["mobile"],
    });

    expect(
      filtered.map((shop) => [
        shop.id,
        shop.locations.map((location) => location.id),
      ]),
    ).toEqual([
      ["roaster", ["roaster-mobile", "roaster-list-only"]],
      ["bakery", ["bakery-mobile"]],
    ]);
    expect(mapLocations(filtered).map((location) => location.id)).toEqual([
      "roaster-mobile",
      "bakery-mobile",
    ]);
    const eitherFormat = filterDiscoveryShops(classified, {
      search: "",
      neighborhoodId: "",
      type: "",
      mapBounds: null,
      shopTypes: ["roaster"],
      locationFormats: ["brick-and-mortar", "mobile"],
    });
    expect(eitherFormat[0].locations).toHaveLength(3);
  });

  it("keeps legacy records when no new filters are selected, without guessing classifications", () => {
    const empty = {
      search: "",
      neighborhoodId: "",
      type: "",
      mapBounds: null,
      shopTypes: [],
      locationFormats: [],
    };
    expect(filterDiscoveryShops(shops, empty)).toHaveLength(2);
    expect(
      filterDiscoveryShops(shops, { ...empty, shopTypes: ["cafe"] }),
    ).toHaveLength(0);
    expect(
      filterDiscoveryShops(shops, { ...empty, locationFormats: ["mobile"] }),
    ).toHaveLength(0);
  });

  it("ignores invalid coordinates and formats simple addresses", () => {
    const [shop] = createDiscoveryShops([
      {
        id: "shop-3",
        details: { name: "No Coordinates" },
        locations: [
          {
            id: "location-3",
            shopId: "shop-3",
            details: {
              coordinates: { latitude: 91, longitude: 0 },
              address: "100 Main Street",
              cityId: "Charlotte",
            },
          },
        ],
      },
    ]);

    expect(shop?.locations[0]?.coordinates).toBeNull();
    expect(shop?.locations[0] && formatLocation(shop.locations[0])).toBe(
      "100 Main Street, Charlotte",
    );
    expect(
      formatLocation({
        id: "location-4",
        shopId: "shop-3",
        shopName: "No Coordinates",
        neighborhoodId: null,
        type: null,
        coordinates: null,
        details: {},
      }),
    ).toBe("");
  });
});
