import { describe, expect, it, vi } from "vitest";
import { approveAccess } from "../src/domain/access";
import { handleReviewedImport } from "../src/imports/reviewed-import-handler";
import { createInMemoryAccessRepository } from "../src/persistence/access-memory";
import { PersistenceError } from "../src/persistence/errors";

function request(body: string): Request {
  return new Request("https://admin.example.test/api/admin/import", {
    method: "POST",
    body,
  });
}

describe("reviewed import endpoint", () => {
  it("checks authorization before parsing the request", async () => {
    const response = await handleReviewedImport(
      {
        access: createInMemoryAccessRepository(),
        verifier: { verify: async () => null },
        geography: {},
        newId: () => "unused",
        commit: vi.fn(),
      },
      request("not json"),
    );
    expect(response.status).toBe(401);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("rejects malformed or oversized input without committing", async () => {
    const access = createInMemoryAccessRepository();
    await access.save(
      approveAccess(null, "user-editor", new Date("2026-11-19")),
    );
    const commit = vi.fn();
    const deps = {
      access,
      verifier: { verify: async () => ({ userId: "user-editor" }) },
      geography: {},
      newId: () => "unused",
      commit,
    };
    expect((await handleReviewedImport(deps, request("{"))).status).toBe(400);
    expect(
      (await handleReviewedImport(deps, request("x".repeat(1_000_001)))).status,
    ).toBe(413);
    expect(commit).not.toHaveBeenCalled();
  });

  it("reports a completed draft import and a transaction conflict", async () => {
    const access = createInMemoryAccessRepository();
    await access.save(
      approveAccess(null, "user-editor", new Date("2026-11-19")),
    );
    const commit = vi.fn().mockResolvedValue(undefined);
    const deps = {
      access,
      verifier: { verify: async () => ({ userId: "user-editor" }) },
      geography: { region: ["city"] },
      newId: vi
        .fn()
        .mockReturnValueOnce("shop")
        .mockReturnValueOnce("location"),
      commit,
    };
    const preview = {
      sourceMetadata: { release: "2026-11" },
      groups: [
        {
          proposedShopName: "Example",
          existingShopId: null,
          candidates: [
            {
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
    const success = await handleReviewedImport(
      deps,
      request(JSON.stringify(preview)),
    );
    expect(await success.json()).toEqual({ ok: true, shops: 1, locations: 1 });
    commit.mockRejectedValue(
      new PersistenceError("conflict", "Already imported."),
    );
    deps.newId.mockReturnValueOnce("shop").mockReturnValueOnce("location");
    const conflict = await handleReviewedImport(
      deps,
      request(JSON.stringify(preview)),
    );
    expect(conflict.status).toBe(409);
  });
});
