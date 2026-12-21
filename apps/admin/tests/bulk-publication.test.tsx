import { describe, expect, it, vi } from "vitest";
import { approveAccess, revokeAccess } from "../src/domain/access";
import type { ShopLocation } from "../src/domain/location";
import type { Shop } from "../src/domain/shop";
import { createInMemoryAccessRepository } from "../src/persistence/access-memory";
import {
  planBulkPublication,
  handleBulkPublication,
  StaleBulkPreviewError,
} from "../src/publication/bulk-publication";

const shop: Shop = {
  id: "shop-1",
  draft: { name: "New name", type: "cafe", links: null, sources: null },
  published: { name: "Old name", type: "cafe", links: null, sources: null },
};

const location: ShopLocation = {
  id: "location-1",
  shopId: shop.id,
  draft: {
    regionId: "region-1",
    cityId: "city-1",
    neighborhoodId: null,
    type: "cafe",
    format: "brick-and-mortar",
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

describe("bulk publication planning", () => {
  it("reports missing classifications in bulk publish but permits unpublication", () => {
    const { type: _type, ...legacyShopDraft } = shop.draft;
    const { format: _format, ...legacyLocationDraft } = location.draft;
    const legacyShop = { ...shop, draft: legacyShopDraft };
    const publishedLocation = {
      ...location,
      draft: legacyLocationDraft,
      published: legacyLocationDraft,
    };
    const result = planBulkPublication(
      "publish",
      [legacyShop],
      [publishedLocation],
    );
    expect(result.issues).toEqual([
      "Shop shop-1: Choose a valid shop type.",
      "Location location-1: Choose a valid location format.",
    ]);
    expect(
      planBulkPublication("unpublish", [legacyShop], [publishedLocation]),
    ).toMatchObject({
      issues: [],
      locations: [{ published: null }],
    });
  });

  it("publishes current drafts, including shops without locations", () => {
    const emptyShop = { ...shop, id: "shop-2", published: null };
    const result = planBulkPublication(
      "publish",
      [shop, emptyShop],
      [location],
    );
    expect(result.issues).toEqual([]);
    expect(result.shops).toHaveLength(2);
    expect(result.shops[0].published?.name).toBe("New name");
    expect(result.locations[0].published).toEqual(location.draft);
  });

  describe("bulk publication endpoint", () => {
    async function setup() {
      const access = createInMemoryAccessRepository();
      await access.save(approveAccess(null, "owner", new Date("2026-01-01")));
      const plan = planBulkPublication("publish", [shop], [location]);
      const store = {
        preview: vi.fn(async () => ({ ...plan, token: "a".repeat(64) })),
        apply: vi.fn(async () => ({ ...plan, token: "a".repeat(64) })),
      };
      const photoDelivery = { copy: vi.fn(async () => {}) };
      const regeneration = { trigger: vi.fn(async () => {}) };
      const deps = {
        access,
        verifier: { verify: async () => ({ userId: "owner" }) },
        store,
        photoDelivery,
        regeneration,
      };
      const request = (body: object) =>
        new Request("https://admin.example.test/api/admin/bulk-publication", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
      return { deps, store, photoDelivery, regeneration, request };
    }

    it("previews without writes and applies with a single regeneration", async () => {
      const { deps, store, regeneration, request } = await setup();
      const preview = await handleBulkPublication(
        deps,
        request({ action: "publish", phase: "preview" }),
      );
      expect(preview.status).toBe(200);
      expect(store.apply).not.toHaveBeenCalled();
      const result = await preview.json();
      expect(result.shopCount).toBe(1);
      const applied = await handleBulkPublication(
        deps,
        request({ action: "publish", phase: "apply", token: result.token }),
      );
      expect(applied.status).toBe(200);
      expect(store.apply).toHaveBeenCalledWith("publish", result.token);
      expect(regeneration.trigger).toHaveBeenCalledOnce();
      expect(regeneration.trigger).toHaveBeenCalledWith({
        action: "bulk-publish",
      });
    });

    it("rejects unauthorized and invalid requests without touching the store", async () => {
      const { deps, store, request } = await setup();
      const unauthorized = { ...deps, verifier: { verify: async () => null } };
      expect(
        (
          await handleBulkPublication(
            unauthorized,
            request({ action: "publish", phase: "preview" }),
          )
        ).status,
      ).toBe(401);
      expect(
        (
          await handleBulkPublication(
            deps,
            request({ action: "publish", phase: "apply" }),
          )
        ).status,
      ).toBe(422);
      expect(store.preview).not.toHaveBeenCalled();
      expect(store.apply).not.toHaveBeenCalled();
    });

    it("reports failed regeneration after the transaction as saved but pending", async () => {
      const { deps, store, regeneration, request } = await setup();
      regeneration.trigger.mockRejectedValueOnce(new Error("offline"));
      const result = await handleBulkPublication(
        deps,
        request({ action: "publish", phase: "apply", token: "a".repeat(64) }),
      );
      expect(store.apply).toHaveBeenCalledOnce();
      expect(result.status).toBe(503);
      expect(await result.json()).toMatchObject({
        error: "public-update-pending",
      });
    });

    it("stops on failed photo delivery without triggering regeneration", async () => {
      const { deps, store, photoDelivery, regeneration, request } =
        await setup();
      const photo = {
        id: "p1",
        alt: "Counter",
        variants: [{ width: 480, height: 320, key: "photos/p1/480.webp" }],
      };
      const withPhoto = { ...shop, draft: { ...shop.draft, photos: [photo] } };
      const plan = planBulkPublication("publish", [withPhoto], [location]);
      store.apply.mockResolvedValueOnce({ ...plan, token: "a".repeat(64) });
      photoDelivery.copy.mockRejectedValueOnce(new Error("offline"));
      const response = await handleBulkPublication(
        deps,
        request({ action: "publish", phase: "apply", token: "a".repeat(64) }),
      );
      expect(response.status).toBe(503);
      expect(await response.json()).toMatchObject({
        error: "photo-delivery-pending",
        deliveryPending: ["shop-1"],
      });
      expect(regeneration.trigger).not.toHaveBeenCalled();
    });

    it("reports stale previews and does not regenerate", async () => {
      const { deps, store, regeneration, request } = await setup();
      store.apply.mockRejectedValueOnce(new StaleBulkPreviewError());
      const response = await handleBulkPublication(
        deps,
        request({ action: "unpublish", phase: "apply", token: "a".repeat(64) }),
      );
      expect(response.status).toBe(409);
      expect(regeneration.trigger).not.toHaveBeenCalled();
    });

    it("rechecks permissions on apply and refuses revoked accounts", async () => {
      const { deps, store, request } = await setup();
      const preview = await handleBulkPublication(
        deps,
        request({ action: "publish", phase: "preview" }),
      );
      const { token } = await preview.json();
      const access = await deps.access.get("owner");
      if (access === null) throw new Error("Missing test access");
      await deps.access.save(revokeAccess(access, new Date("2026-01-02")));
      const result = await handleBulkPublication(
        deps,
        request({ action: "publish", phase: "apply", token }),
      );
      expect(result.status).toBe(403);
      expect(store.apply).not.toHaveBeenCalled();
    });

    it("reports invalid drafts before any external publication work", async () => {
      const { deps, store, regeneration, photoDelivery, request } =
        await setup();
      store.preview.mockResolvedValueOnce({
        ...planBulkPublication(
          "publish",
          [{ ...shop, draft: { ...shop.draft, name: "" } }],
          [location],
        ),
        token: "a".repeat(64),
      });
      const result = await handleBulkPublication(
        deps,
        request({ action: "publish", phase: "preview" }),
      );
      expect(result.status).toBe(422);
      expect(await result.json()).toMatchObject({
        error: "invalid-drafts",
        issues: [expect.stringContaining("shop-1")],
      });
      expect(store.apply).not.toHaveBeenCalled();
      expect(photoDelivery.copy).not.toHaveBeenCalled();
      expect(regeneration.trigger).not.toHaveBeenCalled();
    });

    it("regenerates once after bulk unpublishing", async () => {
      const { deps, store, regeneration, photoDelivery, request } =
        await setup();
      const plan = planBulkPublication(
        "unpublish",
        [shop],
        [{ ...location, published: location.draft }],
      );
      store.apply.mockResolvedValueOnce({ ...plan, token: "a".repeat(64) });
      const result = await handleBulkPublication(
        deps,
        request({ action: "unpublish", phase: "apply", token: "a".repeat(64) }),
      );
      expect(result.status).toBe(200);
      expect(regeneration.trigger).toHaveBeenCalledExactlyOnceWith({
        action: "bulk-unpublish",
      });
      expect(photoDelivery.copy).not.toHaveBeenCalled();
    });

    it("does not trigger regeneration when nothing needs unpublishing", async () => {
      const { deps, store, regeneration, request } = await setup();
      const plan = planBulkPublication("unpublish", [shop], [location]);
      store.apply.mockResolvedValueOnce({ ...plan, token: "a".repeat(64) });
      const result = await handleBulkPublication(
        deps,
        request({ action: "unpublish", phase: "apply", token: "a".repeat(64) }),
      );
      expect(result.status).toBe(200);
      expect(regeneration.trigger).not.toHaveBeenCalled();
    });
  });

  it("unpublishes locations without changing shop snapshots", () => {
    const published = { ...location, published: location.draft };
    const result = planBulkPublication("unpublish", [shop], [published]);
    expect(result.shops).toEqual([]);
    expect(result.locations[0].published).toBeNull();
    expect(result.issues).toEqual([]);
  });

  it("reports all invalid drafts and rejects orphan locations", () => {
    const invalidShop = { ...shop, draft: { ...shop.draft, name: "" } };
    const invalidLocation = { ...location, shopId: "missing" };
    const result = planBulkPublication(
      "publish",
      [invalidShop],
      [invalidLocation],
    );
    expect(result.issues).toHaveLength(2);
    expect(result.issues.join(" ")).toContain("shop-1");
    expect(result.issues.join(" ")).toContain("location-1");
  });
});
