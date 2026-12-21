import { describe, expect, it } from "vitest";
import {
  createPublicMongoReader,
  type PublicDocumentCollection,
  type PublicMongoDatabase,
} from "../src/public-data/public-reader";

class FakeCollection
  implements PublicDocumentCollection<Record<string, unknown>>
{
  constructor(private readonly documents: Record<string, unknown>[]) {}

  async findOne(filter: Record<string, unknown>) {
    const id = filter._id;
    return (this.documents.find((document) => document._id === id) ??
      null) as Record<string, unknown> | null;
  }

  find() {
    return {
      toArray: async () => structuredClone(this.documents),
    };
  }
}

function database(): PublicMongoDatabase {
  const shops = [
    {
      _id: "shop-1",
      published: {
        name: "Published shop",
        links: null,
        logoPhotoId: "photo-1",
        photos: [
          {
            id: "photo-1",
            alt: "Espresso bar",
            variants: [
              { width: 480, height: 320, key: "photos/photo-1/480.webp" },
            ],
          },
        ],
        sources: ["private source"],
        privateNote: "do not export",
      },
    },
    {
      _id: "shop-2",
      published: null,
    },
  ];
  const locations = [
    {
      _id: "location-1",
      shopId: "shop-1",
      published: {
        regionId: "region-1",
        cityId: "city-1",
        type: "cafe",
        sources: ["private source"],
        privateNote: "do not export",
      },
    },
    {
      _id: "location-2",
      shopId: "shop-2",
      published: {
        regionId: "region-1",
        cityId: "city-1",
        type: "cafe",
      },
    },
    {
      _id: "location-3",
      shopId: "shop-1",
      published: null,
    },
  ];
  return {
    collection(name: string) {
      return new FakeCollection(
        name === "shops" ? shops : locations,
      ) as unknown as PublicDocumentCollection<never>;
    },
  };
}

describe("public Mongo reader", () => {
  it.each([
    [
      {
        visible: true,
        source: "Operator",
        verifiedOn: "2026-01-01",
        verifiedCoordinates: { latitude: 35.2, longitude: -80.8 },
      },
      true,
    ],
    [
      {
        visible: false,
        source: "Operator",
        verifiedOn: "2026-01-01",
        verifiedCoordinates: { latitude: 35.2, longitude: -80.8 },
      },
      false,
    ],
    [
      {
        visible: true,
        source: "",
        verifiedOn: "2026-01-01",
        verifiedCoordinates: { latitude: 35.2, longitude: -80.8 },
      },
      false,
    ],
    [
      {
        visible: true,
        source: "Operator",
        verifiedOn: "invalid",
        verifiedCoordinates: { latitude: 35.2, longitude: -80.8 },
      },
      false,
    ],
    [
      {
        visible: true,
        source: "Operator",
        verifiedOn: "2026-01-01",
        verifiedCoordinates: { latitude: 35.3, longitude: -80.8 },
      },
      false,
    ],
    [null, false],
  ])(
    "exposes only verified mobile marker visibility without private evidence",
    async (mobileSpot, mapVisible) => {
      const reader = createPublicMongoReader({
        collection(name: string) {
          return new FakeCollection(
            name === "shops"
              ? [{ _id: "shop-1", published: { name: "Bean", type: "cafe" } }]
              : [
                  {
                    _id: "location-1",
                    shopId: "shop-1",
                    published: {
                      format: "mobile",
                      coordinates: { latitude: 35.2, longitude: -80.8 },
                      mobileSpot,
                    },
                  },
                ],
          ) as unknown as PublicDocumentCollection<never>;
        },
      });
      const [shop] = await reader.list();
      expect(shop.locations[0].details).toEqual({
        format: "mobile",
        coordinates: { latitude: 35.2, longitude: -80.8 },
        mapVisible,
      });
    },
  );

  it("exposes only published shop classifications and location formats", async () => {
    const reader = createPublicMongoReader({
      collection(name: string) {
        return new FakeCollection(
          name === "shops"
            ? [
                {
                  _id: "shop-1",
                  draft: { name: "Unpublished edit", type: "bakery" },
                  published: {
                    name: "Bean",
                    type: "roaster",
                    privateNote: "private",
                  },
                },
              ]
            : [
                {
                  _id: "location-1",
                  shopId: "shop-1",
                  draft: { format: "brick-and-mortar" },
                  published: {
                    type: "cafe",
                    format: "mobile",
                    privateNote: "private",
                  },
                },
              ],
        ) as unknown as PublicDocumentCollection<never>;
      },
    });

    await expect(reader.list()).resolves.toEqual([
      {
        id: "shop-1",
        details: { name: "Bean", type: "roaster" },
        locations: [
          {
            id: "location-1",
            shopId: "shop-1",
            details: { type: "cafe", format: "mobile", mapVisible: false },
          },
        ],
      },
    ]);
  });

  it("returns only published, allowlisted shop and location fields", async () => {
    const reader = createPublicMongoReader(database());

    await expect(reader.list()).resolves.toEqual([
      {
        id: "shop-1",
        details: {
          name: "Published shop",
          links: null,
          logoPhotoId: "photo-1",
          photos: [
            {
              id: "photo-1",
              alt: "Espresso bar",
              variants: [
                { width: 480, height: 320, key: "photos/photo-1/480.webp" },
              ],
            },
          ],
        },
        locations: [
          {
            id: "location-1",
            shopId: "shop-1",
            details: {
              regionId: "region-1",
              cityId: "city-1",
              type: "cafe",
            },
          },
        ],
      },
    ]);
  });

  it("does not return a shop without a published location", async () => {
    const reader = createPublicMongoReader(database());

    await expect(reader.get("shop-2")).resolves.toBeNull();
  });

  it("handles an empty public shop collection", async () => {
    const reader = createPublicMongoReader({
      collection() {
        return new FakeCollection(
          [],
        ) as unknown as PublicDocumentCollection<never>;
      },
    });

    await expect(reader.list()).resolves.toEqual([]);
  });

  it("rejects unsupported public values", async () => {
    const invalidDatabase: PublicMongoDatabase = {
      collection(name: string) {
        const documents =
          name === "shops"
            ? [{ _id: "shop-1", published: { name: () => "invalid" } }]
            : [];
        return {
          findOne: async () => documents[0] ?? null,
          find: () => ({ toArray: async () => documents }),
        } as unknown as PublicDocumentCollection<never>;
      },
    };

    await expect(
      createPublicMongoReader(invalidDatabase).list(),
    ).rejects.toThrow("Public shop data is unavailable.");
  });

  it("hides a published shop with no published locations", async () => {
    const reader = createPublicMongoReader({
      collection(name: string) {
        return new FakeCollection(
          name === "shops"
            ? [{ _id: "shop-1", published: { name: "Shop" } }]
            : [],
        ) as unknown as PublicDocumentCollection<never>;
      },
    });

    await expect(reader.get("shop-1")).resolves.toBeNull();
  });
});
