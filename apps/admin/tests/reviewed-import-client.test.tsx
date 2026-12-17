import { afterEach, describe, expect, it, vi } from "vitest";
import { uploadReviewedImport } from "../src/imports/reviewed-import-client";

afterEach(() => vi.unstubAllGlobals());

describe("reviewed import client", () => {
  it("sends selected JSON to the private import endpoint", async () => {
    const fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true, shops: 2, locations: 3 }), {
        status: 200,
      }),
    );
    vi.stubGlobal("fetch", fetch);
    await expect(
      uploadReviewedImport({ size: 2, text: async () => "{}" }),
    ).resolves.toEqual({ ok: true, shops: 2, locations: 3 });
    expect(fetch).toHaveBeenCalledWith(
      "/api/admin/import",
      expect.objectContaining({
        method: "POST",
        credentials: "same-origin",
        body: "{}",
      }),
    );
  });

  it("reports oversized files and conflicts without claiming success", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response("", { status: 409 }));
    vi.stubGlobal("fetch", fetch);
    expect(
      (await uploadReviewedImport({ size: 1_000_001, text: async () => "" }))
        .ok,
    ).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
    expect(
      (await uploadReviewedImport({ size: 2, text: async () => "{}" })).ok,
    ).toBe(false);
  });

  it("reports uncertain outcomes instead of assuming a failed request wrote nothing", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    expect(
      await uploadReviewedImport({ size: 2, text: async () => "{}" }),
    ).toEqual({
      ok: false,
      message: "Import status is unknown. Check the database before retrying.",
    });
  });

  it("treats a server error as an uncertain import outcome", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("", { status: 503 })),
    );
    expect(
      await uploadReviewedImport({ size: 2, text: async () => "{}" }),
    ).toEqual({
      ok: false,
      message: "Import status is unknown. Check the database before retrying.",
    });
  });

  it("reports rejected previews without claiming they were imported", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("", { status: 422 })),
    );
    expect(
      await uploadReviewedImport({ size: 2, text: async () => "{}" }),
    ).toEqual({
      ok: false,
      message: "Import failed. Check the preview and server configuration.",
    });
  });

  it("rejects invalid successful responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ ok: true, shops: 0, locations: 2 }), {
          status: 200,
        }),
      ),
    );
    expect(
      await uploadReviewedImport({ size: 2, text: async () => "{}" }),
    ).toEqual({
      ok: false,
      message:
        "Import response was invalid. Check the database before retrying.",
    });
  });
});
