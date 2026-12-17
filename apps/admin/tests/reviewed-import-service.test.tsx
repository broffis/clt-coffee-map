import { describe, expect, it, vi } from "vitest";
import { approveAccess } from "../src/domain/access";
import { importReviewed } from "../src/imports/reviewed-import-service";
import { createInMemoryAccessRepository } from "../src/persistence/access-memory";

const request = new Request("https://admin.example.test/api/admin/import", {
  method: "POST",
});
const preview = {
  sourceMetadata: { release: "2026-11" },
  groups: [
    {
      proposedShopName: "Example Coffee",
      existingShopId: null,
      candidates: [
        {
          inputIndex: 0,
          proposed: {
            regionId: "region",
            cityId: "city",
            type: "cafe",
            coordinates: null,
            website: null,
          },
          original: { source_id: "", addresses: [], socials: null },
        },
      ],
    },
  ],
};

describe("reviewed batch import", () => {
  it("denies an unauthenticated request before committing", async () => {
    const commit = vi.fn();
    await expect(
      importReviewed(
        {
          access: createInMemoryAccessRepository(),
          verifier: { verify: async () => null },
          geography: { region: ["city"] },
          newId: () => "unused",
          commit,
        },
        request,
        preview,
      ),
    ).rejects.toThrow();
    expect(commit).not.toHaveBeenCalled();
  });

  it("commits only unpublished drafts for an authorized editor", async () => {
    const access = createInMemoryAccessRepository();
    await access.save(
      approveAccess(null, "user-editor", new Date("2026-11-19")),
    );
    const commit = vi.fn().mockResolvedValue(undefined);
    const ids = ["shop-1", "location-1"];
    const result = await importReviewed(
      {
        access,
        verifier: { verify: async () => ({ userId: "user-editor" }) },
        geography: { region: ["city"] },
        newId: () => ids.shift() ?? "",
        commit,
      },
      request,
      preview,
    );

    expect(result).toEqual({ shops: 1, locations: 1 });
    expect(commit).toHaveBeenCalledWith(
      [expect.objectContaining({ id: "shop-1", published: null })],
      [
        expect.objectContaining({
          id: "location-1",
          shopId: "shop-1",
          published: null,
        }),
      ],
    );
  });

  it("denies an unapproved account and rejects invalid previews before writing", async () => {
    const access = createInMemoryAccessRepository();
    const commit = vi.fn();
    const deps = {
      access,
      verifier: { verify: async () => ({ userId: "user-editor" }) },
      geography: { region: ["city"] },
      newId: () => "unused",
      commit,
    };
    await expect(importReviewed(deps, request, preview)).rejects.toThrow();
    await access.save(
      approveAccess(null, "user-editor", new Date("2026-11-19")),
    );
    await expect(importReviewed(deps, request, null)).rejects.toThrow(
      "Import preview is invalid.",
    );
    expect(commit).not.toHaveBeenCalled();
  });

  it("rejects duplicate generated identifiers before committing", async () => {
    const access = createInMemoryAccessRepository();
    await access.save(
      approveAccess(null, "user-editor", new Date("2026-11-19")),
    );
    const commit = vi.fn();
    await expect(
      importReviewed(
        {
          access,
          verifier: { verify: async () => ({ userId: "user-editor" }) },
          geography: { region: ["city"] },
          newId: () => "same-id",
          commit,
        },
        request,
        preview,
      ),
    ).rejects.toThrow("Import identifiers are invalid.");
    expect(commit).not.toHaveBeenCalled();
  });
});
