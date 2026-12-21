import { describe, expect, it, vi } from "vitest";
import { StaleClassificationPreviewError } from "../src/classification/cutover";
import { handleClassificationCutover } from "../src/classification/cutover-handler";
import { approveAccess, revokeAccess } from "../src/domain/access";
import { createInMemoryAccessRepository } from "../src/persistence/access-memory";

async function setup() {
  const access = createInMemoryAccessRepository();
  await access.save(approveAccess(null, "editor", new Date("2026-01-01")));
  const store = {
    preview: vi.fn(async () => ({
      shops: [],
      locations: [],
      issues: [],
      token: "a".repeat(64),
    })),
    apply: vi.fn(async () => ({
      shops: [],
      locations: [],
      issues: [],
      token: "a".repeat(64),
    })),
  };
  return {
    deps: {
      access,
      store,
      regeneration: { trigger: vi.fn(async () => undefined) },
      verifier: { verify: async () => ({ userId: "editor" }) },
    },
  };
}

describe("temporary classification cutover endpoint", () => {
  it("reports manual refresh as pending after saving without calling a webhook", async () => {
    const { deps } = await setup();
    const result = await handleClassificationCutover(
      deps,
      new Request(
        "https://admin.example.test/api/admin/classification-cutover",
        {
          method: "POST",
          body: JSON.stringify({
            phase: "apply",
            token: "a".repeat(64),
            regenerationMode: "manual",
          }),
        },
      ),
    );
    expect(result.status).toBe(200);
    expect(await result.json()).toMatchObject({
      committed: true,
      publicUpdatePending: true,
    });
    expect(deps.store.apply).toHaveBeenCalledOnce();
    expect(deps.regeneration.trigger).not.toHaveBeenCalled();
  });

  it("does not regenerate when review validation blocks apply", async () => {
    const { deps } = await setup();
    const blocked = {
      shops: [],
      locations: [],
      issues: [
        { kind: "shop" as const, id: "s1", reason: "unreviewed" as const },
      ],
      token: "a".repeat(64),
    };
    const result = await handleClassificationCutover(
      { ...deps, store: { ...deps.store, apply: async () => blocked } },
      new Request(
        "https://admin.example.test/api/admin/classification-cutover",
        {
          method: "POST",
          body: JSON.stringify({ phase: "apply", token: blocked.token }),
        },
      ),
    );
    expect(result.status).toBe(422);
    expect(await result.json()).toMatchObject({
      error: "classification-review-incomplete",
      issues: blocked.issues,
    });
    expect(deps.regeneration.trigger).not.toHaveBeenCalled();
  });

  it("reports regeneration-only failures without accessing the store", async () => {
    const { deps } = await setup();
    deps.regeneration.trigger.mockRejectedValueOnce(new Error("unavailable"));
    const result = await handleClassificationCutover(
      deps,
      new Request(
        "https://admin.example.test/api/admin/classification-cutover",
        {
          method: "POST",
          body: JSON.stringify({ phase: "regenerate" }),
        },
      ),
    );
    expect(result.status).toBe(503);
    expect(await result.json()).toEqual({ error: "public-update-pending" });
    expect(deps.store.apply).not.toHaveBeenCalled();
    expect(deps.store.preview).not.toHaveBeenCalled();
  });

  it("regenerates only after a committed apply, not preview", async () => {
    const { deps } = await setup();
    const request = (phase: string) =>
      new Request(
        "https://admin.example.test/api/admin/classification-cutover",
        {
          method: "POST",
          body: JSON.stringify({ phase, token: "a".repeat(64) }),
        },
      );
    expect(
      (await handleClassificationCutover(deps, request("preview"))).status,
    ).toBe(200);
    expect(deps.regeneration.trigger).not.toHaveBeenCalled();
    const applied = await handleClassificationCutover(deps, request("apply"));
    expect(applied.status).toBe(200);
    expect(await applied.json()).toMatchObject({ committed: true });
    expect(deps.regeneration.trigger).toHaveBeenCalledWith({
      action: "classification-cutover",
    });
    expect(deps.store.apply).toHaveBeenCalledOnce();
  });

  it("reports regeneration failure as committed and permits a regeneration-only retry", async () => {
    const { deps } = await setup();
    deps.regeneration.trigger.mockRejectedValueOnce(new Error("hook failed"));
    const result = await handleClassificationCutover(
      deps,
      new Request(
        "https://admin.example.test/api/admin/classification-cutover",
        {
          method: "POST",
          body: JSON.stringify({ phase: "apply", token: "a".repeat(64) }),
        },
      ),
    );
    expect(result.status).toBe(503);
    expect(await result.json()).toMatchObject({
      error: "public-update-pending",
      committed: true,
    });
    const retry = await handleClassificationCutover(
      deps,
      new Request(
        "https://admin.example.test/api/admin/classification-cutover",
        {
          method: "POST",
          body: JSON.stringify({ phase: "regenerate" }),
        },
      ),
    );
    expect(retry.status).toBe(200);
    expect(await retry.json()).toEqual({ ok: true });
    expect(deps.store.apply).toHaveBeenCalledOnce();
    expect(deps.store.preview).not.toHaveBeenCalled();
    expect(deps.regeneration.trigger).toHaveBeenCalledTimes(2);
  });

  it("requires publish permission", async () => {
    const { deps } = await setup();
    const result = await handleClassificationCutover(
      deps,
      new Request(
        "https://admin.example.test/api/admin/classification-cutover",
        {
          method: "POST",
          body: JSON.stringify({ phase: "preview" }),
        },
      ),
    );
    expect(result.status).toBe(200);
  });

  it("rejects revoked users", async () => {
    const { deps } = await setup();
    const existing = await deps.access.get("editor");
    if (existing === null) throw new Error("Missing test editor.");
    await deps.access.save(revokeAccess(existing, new Date("2026-01-02")));
    const result = await handleClassificationCutover(
      deps,
      new Request(
        "https://admin.example.test/api/admin/classification-cutover",
        {
          method: "POST",
          body: JSON.stringify({ phase: "preview" }),
        },
      ),
    );
    expect(result.status).toBe(403);
  });

  it("returns preview details and stale-preview conflicts", async () => {
    const { deps } = await setup();
    const preview = await handleClassificationCutover(
      deps,
      new Request(
        "https://admin.example.test/api/admin/classification-cutover",
        {
          method: "POST",
          body: JSON.stringify({ phase: "preview" }),
        },
      ),
    );
    expect(preview.status).toBe(200);
    deps.store.apply.mockRejectedValueOnce(
      new StaleClassificationPreviewError(),
    );
    const stale = await handleClassificationCutover(
      deps,
      new Request(
        "https://admin.example.test/api/admin/classification-cutover",
        {
          method: "POST",
          body: JSON.stringify({ phase: "apply", token: "a".repeat(64) }),
        },
      ),
    );
    expect(stale.status).toBe(409);
  });

  it("rejects malformed and incomplete apply requests", async () => {
    const { deps } = await setup();
    const malformed = await handleClassificationCutover(
      deps,
      new Request(
        "https://admin.example.test/api/admin/classification-cutover",
        {
          method: "POST",
          body: "{",
        },
      ),
    );
    expect(malformed.status).toBe(400);
    const incomplete = await handleClassificationCutover(
      deps,
      new Request(
        "https://admin.example.test/api/admin/classification-cutover",
        {
          method: "POST",
          body: JSON.stringify({ phase: "apply" }),
        },
      ),
    );
    expect(incomplete.status).toBe(422);
  });
});
