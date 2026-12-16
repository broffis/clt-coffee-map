import { afterEach, describe, expect, it, vi } from "vitest";
import {
  loadVerificationHistory,
  sendVerification,
} from "../src/editor/verification-client";

afterEach(() => vi.restoreAllMocks());

describe("verification client", () => {
  const input = {
    kind: "shop-open" as const,
    id: "s1",
    name: "Bean",
    verifiedOn: "2026-12-16",
  };
  const locationEvent = {
    _id: "v2",
    kind: "location",
    shopId: "s1",
    locationId: "l1",
    cityId: "Charlotte",
    verifiedOn: "2026-12-16",
    recordedAt: "2026-12-16T21:00:00Z",
    address: {
      streetLine1: "1 Main St",
      streetLine2: null,
      postalCode: "28202",
    },
    coordinates: { latitude: 35, longitude: -80 },
  };

  it("accepts a complete location snapshot and rejects malformed snapshots", async () => {
    const fetch = vi.spyOn(globalThis, "fetch");
    fetch.mockResolvedValueOnce(Response.json({ events: [locationEvent] }));
    expect(await loadVerificationHistory()).toMatchObject({
      ok: true,
      events: [locationEvent],
    });
    for (const invalid of [
      null,
      { ...locationEvent, kind: "other" },
      { ...locationEvent, locationId: null },
      { ...locationEvent, cityId: null },
      { ...locationEvent, address: null },
      {
        ...locationEvent,
        address: { ...locationEvent.address, postalCode: 42 },
      },
      {
        ...locationEvent,
        address: { ...locationEvent.address, streetLine2: 42 },
      },
      { ...locationEvent, coordinates: null },
      { ...locationEvent, coordinates: { latitude: "35", longitude: -80 } },
    ]) {
      fetch.mockResolvedValueOnce(Response.json({ events: [invalid] }));
      expect(await loadVerificationHistory()).toMatchObject({ ok: false });
    }
  });

  it("reports authorization and uncertain server failures and accepts explicit success", async () => {
    const fetch = vi.spyOn(globalThis, "fetch");
    for (const status of [401, 403]) {
      fetch.mockResolvedValueOnce(Response.json({}, { status }));
      expect(await sendVerification(input)).toMatchObject({
        ok: false,
        message: expect.stringMatching(/session/i),
      });
    }
    fetch.mockResolvedValueOnce(Response.json({}, { status: 503 }));
    expect(await sendVerification(input)).toMatchObject({
      ok: false,
      message: expect.stringMatching(/uncertain/i),
    });
    fetch.mockResolvedValueOnce(Response.json({ ok: true }));
    expect(await sendVerification(input)).toEqual({ ok: true });
  });

  it("reports conflicts and uncertain network outcomes", async () => {
    const fetch = vi.spyOn(globalThis, "fetch");
    fetch.mockResolvedValueOnce(Response.json({ ok: false }, { status: 409 }));
    expect(
      await sendVerification({
        kind: "shop-open",
        id: "s1",
        name: "Bean",
        verifiedOn: "2026-12-16",
      }),
    ).toEqual({ ok: false, message: expect.stringMatching(/changed/i) });
    fetch.mockRejectedValueOnce(new TypeError("network"));
    expect(
      await sendVerification({
        kind: "shop-open",
        id: "s1",
        name: "Bean",
        verifiedOn: "2026-12-16",
      }),
    ).toEqual({ ok: false, message: expect.stringMatching(/uncertain/i) });
  });

  it("loads private confirmation history and rejects malformed results", async () => {
    const fetch = vi.spyOn(globalThis, "fetch");
    fetch.mockResolvedValueOnce(
      Response.json({
        events: [
          {
            _id: "v1",
            kind: "shop-open",
            shopId: "s1",
            name: "Bean",
            recordedAt: "2026-12-16",
            verifiedOn: "2026-12-16",
          },
        ],
      }),
    );
    expect(await loadVerificationHistory()).toMatchObject({
      ok: true,
      events: [{ _id: "v1" }],
    });
    fetch.mockResolvedValueOnce(Response.json({ events: [{}] }));
    expect(await loadVerificationHistory()).toMatchObject({ ok: false });
  });

  it("does not claim success for an unexpected 200 response", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({}));
    expect(
      await sendVerification({
        kind: "shop-open",
        id: "s1",
        name: "Bean",
        verifiedOn: "2026-12-16",
      }),
    ).toEqual({ ok: false, message: expect.stringMatching(/uncertain/i) });
  });
});
