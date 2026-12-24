import { afterEach, describe, expect, it, vi } from "vitest";
import { updateLocationPublication } from "../src/editor/publication-client";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("updateLocationPublication", () => {
  it("posts the requested publication action", async () => {
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(Response.json({ ok: true }));

    await expect(
      updateLocationPublication("shop-1", "location-1", "publish-location"),
    ).resolves.toEqual({ ok: true });

    expect(fetch).toHaveBeenCalledWith(
      "/api/admin/publication",
      expect.objectContaining({
        method: "POST",
        credentials: "same-origin",
        body: JSON.stringify({
          shopId: "shop-1",
          locationId: "location-1",
          action: "publish-location",
        }),
      }),
    );
  });

  it("omits a location id when republishing shop details", async () => {
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(Response.json({ ok: true }));

    await expect(
      updateLocationPublication("shop-1", undefined, "republish-shop"),
    ).resolves.toEqual({ ok: true });

    expect(fetch).toHaveBeenCalledWith(
      "/api/admin/publication",
      expect.objectContaining({
        body: JSON.stringify({
          shopId: "shop-1",
          action: "republish-shop",
        }),
      }),
    );
  });

  it.each([
    [401, /sign in again/i],
    [403, /not approved/i],
    [422, /could not be published/i],
    [503, /try again later/i],
  ])("maps status %s to a safe message", async (status, message) => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(null, { status }),
    );

    await expect(
      updateLocationPublication("shop-1", "location-1", "unpublish-location"),
    ).resolves.toEqual({ ok: false, message: expect.stringMatching(message) });
  });

  it("describes a republish validation failure", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(null, { status: 422 }),
    );

    await expect(
      updateLocationPublication("shop-1", undefined, "republish-shop"),
    ).resolves.toEqual({
      ok: false,
      message: "The shop details could not be republished.",
    });
  });

  it.each([
    "Choose a valid shop type.",
    "Choose a valid location format.",
    "The published shop type is missing or invalid. Complete classification cutover or republish the classified shop draft; republishing applies all shop draft edits.",
  ])("shows an actionable classification error: %s", async (message) => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json({ ok: false, errors: { form: message } }, { status: 422 }),
    );
    await expect(
      updateLocationPublication("shop-1", "location-1", "publish-location"),
    ).resolves.toEqual({ ok: false, message });
  });

  it("does not display unexpected validation details", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json(
        { ok: false, errors: { form: "Unexpected internal details" } },
        { status: 422 },
      ),
    );
    await expect(
      updateLocationPublication("shop-1", "location-1", "publish-location"),
    ).resolves.toEqual({
      ok: false,
      message: "This location could not be published.",
    });
  });

  it("explains that publication was saved when photo delivery fails", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json({ error: "photo-delivery-pending" }, { status: 503 }),
    );

    await expect(
      updateLocationPublication("shop-1", "location-1", "publish-location"),
    ).resolves.toEqual({
      ok: false,
      saved: true,
      message:
        "The change was saved, but photos could not be delivered. Select Retry photo delivery.",
    });
  });

  it("identifies a saved publication when the public update fails", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json({ error: "public-update-pending" }, { status: 503 }),
    );
    await expect(
      updateLocationPublication("shop-1", "location-1", "publish-location"),
    ).resolves.toEqual({
      ok: false,
      saved: true,
      message: expect.stringMatching(/saved.*public update/i),
    });
  });

  it("maps network failures to a safe message", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("network"));

    await expect(
      updateLocationPublication("shop-1", "location-1", "publish-location"),
    ).resolves.toEqual({
      ok: false,
      message: expect.stringMatching(/connection/i),
    });
  });
});
