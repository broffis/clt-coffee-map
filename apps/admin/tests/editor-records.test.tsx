import { describe, expect, it } from "vitest";
import type { SessionVerifier } from "../src/authentication/session";
import { approveAccess } from "../src/domain/access";
import { handleEditorRecords } from "../src/editor/editor-records";
import { createInMemoryAccessRepository } from "../src/persistence/access-memory";
import { PersistenceError } from "../src/persistence/errors";
import { createInMemoryRepositories } from "../src/persistence/memory";

const NOW = new Date("2026-11-18T20:00:00.000Z");
const request = new Request("https://admin.example.test/api/admin/shops");
const verified: SessionVerifier<Request> = {
  verify: async () => ({ userId: "user_editor" }),
};

const details = {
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

async function setup() {
  const access = createInMemoryAccessRepository();
  await access.save(approveAccess(null, "user_editor", NOW));
  const repositories = createInMemoryRepositories();
  await repositories.shops.save({
    id: "shop-1",
    draft: { name: "Bean There", links: null, sources: null },
    published: null,
  });
  await repositories.locations.save({
    id: "loc-1",
    shopId: "shop-1",
    draft: details,
    published: null,
  });
  return {
    repositories,
    deps: {
      access,
      repositories,
      verifier: verified,
      geography: { region: ["city"] },
    },
  };
}

describe("editor records endpoint", () => {
  it("returns the draft shop type rather than the published type", async () => {
    const { repositories, deps } = await setup();
    const details = { name: "Bean", links: null, sources: null };
    await repositories.shops.save({
      id: "shop-1",
      draft: { ...details, type: "roaster" },
      published: { ...details, type: "cafe" },
    });
    const response = await handleEditorRecords(deps, request);
    expect(await response.json()).toMatchObject({
      shops: [{ id: "shop-1", type: "roaster" }],
    });
  });

  it("returns private mobile-spot evidence for editing", async () => {
    const { repositories, deps } = await setup();
    const mobileSpot = {
      visible: true,
      source: "Shop announcement",
      verifiedOn: "2026-01-01",
      verifiedCoordinates: { latitude: 35.2, longitude: -80.8 },
    };
    await repositories.locations.save({
      id: "loc-1",
      shopId: "shop-1",
      draft: { ...details, format: "mobile", mobileSpot },
      published: null,
    });
    const response = await handleEditorRecords(deps, request);
    expect(await response.json()).toMatchObject({
      shops: [{ locations: [{ id: "loc-1", mobileSpot }] }],
    });
  });

  it("returns the draft location format without substituting the published value", async () => {
    const { repositories, deps } = await setup();
    await repositories.locations.save({
      id: "loc-1",
      shopId: "shop-1",
      draft: { ...details, format: "mobile" },
      published: { ...details, format: "brick-and-mortar" },
    });
    const response = await handleEditorRecords(deps, request);
    expect(await response.json()).toMatchObject({
      shops: [{ locations: [{ id: "loc-1", format: "mobile" }] }],
    });
  });

  it("returns existing hours and geography for editing", async () => {
    const { repositories, deps } = await setup();
    const regularHours = {
      timeZone: "America/New_York",
      source: { url: "https://shop.example/hours", verifiedOn: "2026-01-01" },
      days: {
        monday: { status: "closed" as const },
        tuesday: { status: "unknown" as const },
        wednesday: { status: "unknown" as const },
        thursday: { status: "unknown" as const },
        friday: { status: "unknown" as const },
        saturday: { status: "unknown" as const },
        sunday: { status: "unknown" as const },
      },
    };
    await repositories.locations.save({
      id: "loc-1",
      shopId: "shop-1",
      published: null,
      draft: {
        ...details,
        hoursInfoUrl: "https://shop.example/hours",
        regularHours,
      },
    });
    const response = await handleEditorRecords(deps, request);
    expect(await response.json()).toMatchObject({
      geography: { region: ["city"] },
      shops: [
        {
          locations: [
            {
              regionId: "region",
              cityId: "city",
              regularHours,
              hoursInfoUrl: "https://shop.example/hours",
            },
          ],
        },
      ],
    });
  });

  it("keeps records accessible and reports unavailable geography configuration", async () => {
    const { deps } = await setup();
    const response = await handleEditorRecords(
      {
        ...deps,
        get geography(): never {
          throw new PersistenceError("configuration", "invalid geography");
        },
      },
      request,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      geography: null,
      shops: [{ id: "shop-1" }],
    });
  });
  it("returns the draft logo selection for editing", async () => {
    const { repositories, deps } = await setup();
    const shop = await repositories.shops.get("shop-1");
    if (shop === null) {
      throw new Error("Expected shop fixture.");
    }
    await repositories.shops.save({
      ...shop,
      draft: { ...shop.draft, logoPhotoId: "photo-1" },
    });
    const response = await handleEditorRecords(deps, request);
    expect(await response.json()).toMatchObject({
      shops: [{ logoPhotoId: "photo-1" }],
    });
  });

  it("returns draft shops with their locations, privately", async () => {
    const { deps } = await setup();

    const response = await handleEditorRecords(deps, request);

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.json()).toEqual({
      geography: { region: ["city"] },
      shops: [
        {
          id: "shop-1",
          name: "Bean There",
          website: "",
          photos: [],
          published: false,
          locations: [
            {
              id: "loc-1",
              published: false,
              cityId: "city",
              regionId: "region",
              neighborhoodId: null,
              type: "cafe",
              streetLine1: "",
              streetLine2: "",
              postalCode: "",
              latitude: "",
              longitude: "",
              website: "",
              hoursInfoUrl: "",
              regularHours: null,
            },
          ],
        },
      ],
    });
  });

  it("returns 401 for an unsigned request", async () => {
    const { deps } = await setup();

    const response = await handleEditorRecords(
      { ...deps, verifier: { verify: async () => null } },
      request,
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "unauthenticated" });
  });

  it("returns 403 without approval", async () => {
    const { deps } = await setup();

    const response = await handleEditorRecords(
      { ...deps, access: createInMemoryAccessRepository() },
      request,
    );

    expect(response.status).toBe(403);
  });

  it("returns 503 without leaking persistence details", async () => {
    const { deps } = await setup();
    const failing = {
      ...deps.repositories,
      shops: {
        ...deps.repositories.shops,
        list: async () => {
          throw new PersistenceError("configuration", "MONGODB_URI secret");
        },
      },
    };

    const response = await handleEditorRecords(
      { ...deps, repositories: failing },
      request,
    );

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "unavailable" });
  });
});
