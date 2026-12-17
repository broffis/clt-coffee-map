import { afterEach, describe, expect, it, vi } from "vitest";
import { requestBulkPublication } from "../src/editor/bulk-publication-client";

afterEach(() => vi.restoreAllMocks());

const preview = {
  shopCount: 1,
  locationCount: 1,
  shops: [{ id: "s1", name: "Bean" }],
  locations: [{ id: "l1", shopId: "s1" }],
  issues: [],
  token: "a".repeat(64),
};

describe("bulk publication client", () => {
  it("sends a same-origin preview request and preserves the preview token", async () => {
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        new Response(JSON.stringify(preview), { status: 200 }),
      );
    expect(await requestBulkPublication("publish", "preview")).toMatchObject({
      ok: true,
      token: preview.token,
    });
    expect(fetch).toHaveBeenCalledWith(
      "/api/admin/bulk-publication",
      expect.objectContaining({
        method: "POST",
        credentials: "same-origin",
        body: JSON.stringify({ action: "publish", phase: "preview" }),
      }),
    );
  });

  it.each([
    ["stale-preview", 409, "Records changed"],
    ["photo-delivery-pending", 503, "Database changes were saved"],
    ["public-update-pending", 503, "public regeneration failed"],
  ])("reports %s explicitly", async (error, status, message) => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ error }), { status }),
    );
    expect(
      await requestBulkPublication("publish", "apply", preview.token),
    ).toMatchObject({ ok: false, message: expect.stringContaining(message) });
  });

  it("treats a network failure during apply as uncertain", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));
    expect(
      await requestBulkPublication("unpublish", "apply", preview.token),
    ).toMatchObject({
      ok: false,
      message: expect.stringContaining("uncertain"),
    });
  });

  it("reports all validation issues and fails closed on malformed responses", async () => {
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ...preview,
            issues: ["Shop s1: invalid"],
            error: "invalid-drafts",
          }),
          { status: 422 },
        ),
      )
      .mockResolvedValueOnce(new Response("{}", { status: 200 }));
    expect(await requestBulkPublication("publish", "preview")).toMatchObject({
      ok: false,
      issues: ["Shop s1: invalid"],
    });
    expect(
      await requestBulkPublication("publish", "apply", preview.token),
    ).toMatchObject({
      ok: false,
      message: expect.stringContaining("uncertain"),
    });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
