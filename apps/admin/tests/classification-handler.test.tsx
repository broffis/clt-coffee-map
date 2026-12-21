import { describe, expect, it, vi } from "vitest";
import { handleClassificationRequest } from "../src/classification/handler";
import { StaleClassificationError } from "../src/classification/review";
import { approveAccess, revokeAccess } from "../src/domain/access";
import { createInMemoryAccessRepository } from "../src/persistence/access-memory";

async function setup() {
  const access = createInMemoryAccessRepository();
  await access.save(approveAccess(null, "editor", new Date("2026-01-01")));
  const store = {
    list: vi.fn(async () => ({ shops: [], locations: [], reviews: [] })),
    confirm: vi.fn(async () => undefined),
    preview: vi.fn(async () => ({
      token: "a".repeat(64),
      issues: [],
      shops: [],
      locations: [],
    })),
    apply: vi.fn(async () => ({
      token: "a".repeat(64),
      issues: [],
      shops: [],
      locations: [],
    })),
  };
  const regeneration = { trigger: vi.fn(async () => undefined) };
  const deps = {
    access,
    store,
    regeneration,
    verifier: { verify: async () => ({ userId: "editor" }) },
  };
  return { access, store, regeneration, deps };
}

describe("classification review endpoint", () => {
  it("allows an approved editor to list private review data", async () => {
    const { deps, store } = await setup();
    const result = await handleClassificationRequest(
      deps,
      new Request("https://admin.example.test/api/admin/classification"),
    );
    expect(result.status).toBe(200);
    expect(result.headers.get("Cache-Control")).toBe("private, no-store");
    expect(store.list).toHaveBeenCalledOnce();
  });

  it("includes server-generated fingerprints and unconfirmed suggestions", async () => {
    const { deps } = await setup();
    const shop = {
      id: "s1",
      draft: { name: "Bean", links: null, sources: null },
      published: null,
    };
    const store = {
      ...deps.store,
      list: async () => ({ shops: [shop], locations: [], reviews: [] }),
    };
    const result = await handleClassificationRequest(
      { ...deps, store },
      new Request("https://admin.example.test/api/admin/classification"),
    );
    const body = await result.json();
    expect(body.shops[0].fingerprint).toMatch(/^[a-f0-9]{64}$/);
    expect(body.shops[0].suggestedType).toBeNull();
    expect(body.reviews).toEqual([]);
  });

  it("rejects revoked users before accessing review records", async () => {
    const { access, deps, store } = await setup();
    const existing = await access.get("editor");
    if (existing === null) throw new Error("Missing test editor.");
    await access.save(revokeAccess(existing, new Date("2026-01-02")));
    const result = await handleClassificationRequest(
      deps,
      new Request("https://admin.example.test/api/admin/classification"),
    );
    expect(result.status).toBe(403);
    expect(store.list).not.toHaveBeenCalled();
  });

  it("checks input before confirming a classification", async () => {
    const { deps, store } = await setup();
    const result = await handleClassificationRequest(
      deps,
      new Request("https://admin.example.test/api/admin/classification", {
        method: "POST",
        body: JSON.stringify({
          action: "confirm",
          kind: "shop",
          id: "s1",
          value: "mobile",
          fingerprint: "a".repeat(64),
        }),
      }),
    );
    expect(result.status).toBe(422);
    expect(store.confirm).not.toHaveBeenCalled();
  });

  it("uses the signed-in reviewer and refuses unsupported methods", async () => {
    const { deps, store } = await setup();
    const payload = {
      action: "confirm",
      kind: "shop",
      id: "s1",
      value: "cafe",
      fingerprint: "a".repeat(64),
      reviewerId: "someone-else",
    };
    const url = "https://admin.example.test/api/admin/classification";
    const invalidMethod = await handleClassificationRequest(
      deps,
      new Request(url, { method: "PUT", body: JSON.stringify(payload) }),
    );
    expect(invalidMethod.status).toBe(405);
    expect(store.confirm).not.toHaveBeenCalled();
    const result = await handleClassificationRequest(
      deps,
      new Request(url, { method: "POST", body: JSON.stringify(payload) }),
    );
    expect(result.status).toBe(200);
    expect(store.confirm).toHaveBeenCalledWith({
      kind: "shop",
      id: "s1",
      value: "cafe",
      fingerprint: "a".repeat(64),
      reviewerId: "editor",
    });
  });

  it("reports a stale location confirmation without claiming success", async () => {
    const { deps, store } = await setup();
    store.confirm.mockRejectedValueOnce(new StaleClassificationError());
    const result = await handleClassificationRequest(
      deps,
      new Request("https://admin.example.test/api/admin/classification", {
        method: "POST",
        body: JSON.stringify({
          action: "confirm",
          kind: "location",
          id: "l1",
          value: "mobile",
          fingerprint: "a".repeat(64),
        }),
      }),
    );
    expect(result.status).toBe(409);
    expect(await result.json()).toEqual({ error: "stale-review" });
    expect(store.confirm).toHaveBeenCalledWith({
      kind: "location",
      id: "l1",
      value: "mobile",
      fingerprint: "a".repeat(64),
      reviewerId: "editor",
    });
  });

  it("rejects malformed JSON and invalid fingerprints", async () => {
    const { deps, store } = await setup();
    const url = "https://admin.example.test/api/admin/classification";
    const malformed = await handleClassificationRequest(
      deps,
      new Request(url, { method: "POST", body: "{" }),
    );
    expect(malformed.status).toBe(400);
    const invalid = await handleClassificationRequest(
      deps,
      new Request(url, {
        method: "POST",
        body: JSON.stringify({
          action: "confirm",
          kind: "location",
          id: "l1",
          value: "mobile",
          fingerprint: "invalid",
        }),
      }),
    );
    expect(invalid.status).toBe(422);
    expect(store.confirm).not.toHaveBeenCalled();
  });
});
