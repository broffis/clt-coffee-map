import { describe, expect, it, vi } from "vitest";
import { createVerificationRepository } from "../src/persistence/verification-mongo";

describe("verification persistence", () => {
  it("stores shop confirmation separately with the reviewed snapshot", async () => {
    const matches = vi.fn(async () => true);
    const save = vi.fn(async () => undefined);
    const repository = createVerificationRepository(
      matches,
      save,
      () => "event-1",
    );
    await repository.confirmShopOpen("s1", "Bean", {
      verifiedOn: "2026-12-16",
      recordedAt: "2026-12-16T21:00:00.000Z",
      reviewerId: "editor",
    });
    expect(matches).toHaveBeenCalledWith("shops", {
      _id: "s1",
      "draft.name": "Bean",
    });
    expect(save).toHaveBeenCalledWith({
      _id: "event-1",
      kind: "shop-open",
      shopId: "s1",
      name: "Bean",
      basis: "personal knowledge",
      verifiedOn: "2026-12-16",
      recordedAt: "2026-12-16T21:00:00.000Z",
      reviewerId: "editor",
    });
  });

  it("does not record a changed location", async () => {
    const matches = vi.fn(async () => false);
    const save = vi.fn(async () => undefined);
    const repository = createVerificationRepository(
      matches,
      save,
      () => "event-1",
    );
    const address = {
      streetLine1: "1 Main St",
      streetLine2: null,
      postalCode: null,
    };
    const coordinates = { latitude: 35, longitude: -80 };
    expect(
      await repository.confirmLocation(
        "l1",
        "s1",
        "Charlotte",
        address,
        coordinates,
        {
          verifiedOn: "2026-12-16",
          recordedAt: "2026-12-16T21:00:00.000Z",
          reviewerId: "editor",
        },
      ),
    ).toBe(false);
    expect(save).not.toHaveBeenCalled();
  });

  it("records the reviewed location fields without depending on document field order", async () => {
    const matches = vi.fn(async () => true);
    const save = vi.fn(async () => undefined);
    const repository = createVerificationRepository(matches, save, () => "v1");
    const address = {
      streetLine1: "1 Main St",
      streetLine2: null,
      postalCode: "28202",
    };
    const coordinates = { latitude: 35, longitude: -80 };
    const review = {
      verifiedOn: "2026-12-16",
      recordedAt: "2026-12-16T21:00:00.000Z",
      reviewerId: "editor",
    };
    expect(
      await repository.confirmLocation(
        "l1",
        "s1",
        "Charlotte",
        address,
        coordinates,
        review,
      ),
    ).toBe(true);
    expect(matches).toHaveBeenCalledWith("locations", {
      _id: "l1",
      shopId: "s1",
      "draft.cityId": "Charlotte",
      "draft.address.streetLine1": "1 Main St",
      "draft.address.streetLine2": null,
      "draft.address.postalCode": "28202",
      "draft.coordinates.latitude": 35,
      "draft.coordinates.longitude": -80,
    });
    expect(save).toHaveBeenCalledWith({
      _id: "v1",
      kind: "location",
      locationId: "l1",
      shopId: "s1",
      cityId: "Charlotte",
      address,
      coordinates,
      basis: "personal knowledge",
      ...review,
    });
  });
});
