import { describe, expect, it, vi } from "vitest";
import { approveAccess, revokeAccess } from "../src/domain/access";
import {
  handleVerification,
  handleVerificationHistory,
} from "../src/editor/verification-handler";
import { createInMemoryAccessRepository } from "../src/persistence/access-memory";

describe("verification endpoint", () => {
  it("denies unauthenticated writes and rejects invalid requests", async () => {
    const access = createInMemoryAccessRepository();
    await access.save(approveAccess(null, "editor", new Date("2026-12-16")));
    const repository = {
      confirmShopOpen: vi.fn(async () => true),
      confirmLocation: vi.fn(async () => true),
    };
    const request = () =>
      new Request("https://admin.example.test/api/admin/verification", {
        method: "POST",
        body: JSON.stringify({ kind: "wrong" }),
      });
    const deps = { access, repository, now: () => new Date("2026-12-16") };
    expect(
      (
        await handleVerification(
          { ...deps, verifier: { verify: async () => null } },
          request(),
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await handleVerification(
          { ...deps, verifier: { verify: async () => ({ userId: "editor" }) } },
          request(),
        )
      ).status,
    ).toBe(400);
    expect(repository.confirmShopOpen).not.toHaveBeenCalled();
  });

  it("only lets approved admins read recent confirmations", async () => {
    const access = createInMemoryAccessRepository();
    await access.save(approveAccess(null, "editor", new Date("2026-12-16")));
    const list = vi.fn(async () => [{ kind: "shop-open", shopId: "s1" }]);
    const request = new Request(
      "https://admin.example.test/api/admin/verification",
    );
    const deps = { access, list };
    expect(
      (
        await handleVerificationHistory(
          { ...deps, verifier: { verify: async () => null } },
          request,
        )
      ).status,
    ).toBe(401);
    expect(list).not.toHaveBeenCalled();
    const response = await handleVerificationHistory(
      { ...deps, verifier: { verify: async () => ({ userId: "editor" }) } },
      request,
    );
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.json()).toEqual({
      events: [{ kind: "shop-open", shopId: "s1" }],
    });
  });

  it("denies writes and history reads immediately after revocation", async () => {
    const access = createInMemoryAccessRepository();
    const approved = approveAccess(null, "editor", new Date("2026-12-16"));
    await access.save(revokeAccess(approved, new Date("2026-12-16")));
    const repository = {
      confirmShopOpen: vi.fn(async () => true),
      confirmLocation: vi.fn(async () => true),
    };
    const list = vi.fn(async () => []);
    const verifier = { verify: async () => ({ userId: "editor" }) };
    const post = new Request(
      "https://admin.example.test/api/admin/verification",
      {
        method: "POST",
        body: JSON.stringify({
          kind: "shop-open",
          id: "s1",
          name: "Bean",
          verifiedOn: "2026-12-16",
        }),
      },
    );
    const get = new Request(
      "https://admin.example.test/api/admin/verification",
    );
    expect(
      (
        await handleVerification(
          { access, verifier, repository, now: () => new Date("2026-12-16") },
          post,
        )
      ).status,
    ).toBe(403);
    expect(
      (await handleVerificationHistory({ access, verifier, list }, get)).status,
    ).toBe(403);
    expect(repository.confirmShopOpen).not.toHaveBeenCalled();
    expect(list).not.toHaveBeenCalled();
  });
});
