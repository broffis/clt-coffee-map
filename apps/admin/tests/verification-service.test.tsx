import { describe, expect, it, vi } from "vitest";
import { approveAccess } from "../src/domain/access";
import { recordVerification } from "../src/editor/verification-service";
import { createInMemoryAccessRepository } from "../src/persistence/access-memory";

const request = new Request(
  "https://admin.example.test/api/admin/verification",
);
const verified = { verify: async () => ({ userId: "editor" }) };
const now = new Date("2026-12-16T21:00:00Z");

async function setup() {
  const access = createInMemoryAccessRepository();
  await access.save(approveAccess(null, "editor", now));
  const repository = {
    confirmShopOpen: vi.fn(async () => true),
    confirmLocation: vi.fn(async () => true),
  };
  return { access, verifier: verified, repository, now: () => now };
}

describe("verification service", () => {
  const validLocation = {
    kind: "location",
    id: "l1",
    verifiedOn: "2026-12-16",
    shopId: "s1",
    cityId: "Charlotte",
    address: { streetLine1: "1 Main St", streetLine2: null, postalCode: null },
    coordinates: { latitude: 35, longitude: -80 },
  };

  it.each([
    null,
    { ...validLocation, verifiedOn: "2026-02-30" },
    { ...validLocation, verifiedOn: "2026-12-17" },
    { ...validLocation, verifiedOn: 42 },
    { ...validLocation, id: "" },
    { ...validLocation, id: " l1" },
    { ...validLocation, shopId: "" },
    { ...validLocation, cityId: "" },
    { ...validLocation, address: null },
    {
      ...validLocation,
      address: { ...validLocation.address, streetLine1: "" },
    },
    {
      ...validLocation,
      address: { ...validLocation.address, streetLine2: 42 },
    },
    { ...validLocation, address: { ...validLocation.address, postalCode: 42 } },
    { ...validLocation, coordinates: null },
    { ...validLocation, coordinates: { latitude: 91, longitude: -80 } },
    { ...validLocation, coordinates: { latitude: 35, longitude: -181 } },
    { ...validLocation, coordinates: { latitude: "35", longitude: -80 } },
  ])("rejects invalid confirmation input %#", async (input) => {
    const deps = await setup();
    expect(await recordVerification(deps, request, input)).toEqual({
      ok: false,
      error: "invalid",
    });
    expect(deps.repository.confirmLocation).not.toHaveBeenCalled();
    expect(deps.repository.confirmShopOpen).not.toHaveBeenCalled();
  });

  it("requires current edit permission before writing", async () => {
    const deps = await setup();
    await expect(
      recordVerification(
        { ...deps, verifier: { verify: async () => null } },
        request,
        {
          kind: "shop-open",
          id: "s1",
          name: "Bean There",
          verifiedOn: "2026-12-16",
        },
      ),
    ).rejects.toThrow();
    expect(deps.repository.confirmShopOpen).not.toHaveBeenCalled();
  });

  it("records shop confirmation with the authenticated reviewer and date", async () => {
    const deps = await setup();
    await expect(
      recordVerification(deps, request, {
        kind: "shop-open",
        id: "s1",
        name: "Bean There",
        verifiedOn: "2026-12-15",
      }),
    ).resolves.toEqual({ ok: true });
    expect(deps.repository.confirmShopOpen).toHaveBeenCalledWith(
      "s1",
      "Bean There",
      {
        verifiedOn: "2026-12-15",
        recordedAt: "2026-12-16T21:00:00.000Z",
        reviewerId: "editor",
      },
    );
  });

  it("requires complete location details and reports changed records", async () => {
    const deps = await setup();
    expect(
      await recordVerification(deps, request, {
        kind: "location",
        id: "l1",
        verifiedOn: "2026-12-16",
        shopId: "s1",
        cityId: "Charlotte",
        address: {
          streetLine1: "1 Main St",
          streetLine2: null,
          postalCode: null,
        },
        coordinates: { latitude: 35, longitude: -80 },
      }),
    ).toEqual({ ok: true });
    deps.repository.confirmLocation.mockResolvedValueOnce(false);
    expect(
      await recordVerification(deps, request, {
        kind: "location",
        id: "l1",
        verifiedOn: "2026-12-16",
        shopId: "s1",
        cityId: "Charlotte",
        address: {
          streetLine1: "1 Main St",
          streetLine2: null,
          postalCode: null,
        },
        coordinates: { latitude: 35, longitude: -80 },
      }),
    ).toEqual({ ok: false, error: "changed" });
    expect(
      await recordVerification(deps, request, {
        kind: "location",
        id: "l1",
        shopId: "s1",
        address: null,
        coordinates: null,
      }),
    ).toEqual({ ok: false, error: "invalid" });
  });
});
