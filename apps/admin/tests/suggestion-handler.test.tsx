import { describe, expect, it, vi } from "vitest";
import { approveAccess, revokeAccess } from "../src/domain/access";
import { createInMemoryAccessRepository } from "../src/persistence/access-memory";
import { PersistenceError } from "../src/persistence/errors";
import {
  handleSuggestionAction,
  handleSuggestionList,
} from "../src/suggestions/suggestion-handler";

const now = new Date("2026-11-30T12:00:00Z");
const request = new Request("https://admin.example.test/api/admin/suggestions");
const post = (body: unknown) =>
  new Request(request.url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

function setup() {
  const access = createInMemoryAccessRepository();
  const suggestions = {
    list: vi.fn(async () => []),
    markReviewed: vi.fn(async () => {}),
    setRetained: vi.fn(async () => {}),
    delete: vi.fn(async () => {}),
  };
  return {
    access,
    suggestions,
    deps: {
      access,
      suggestions,
      verifier: { verify: async () => ({ userId: "editor-1" }) },
      now: () => now,
    },
  };
}

describe("private suggestion inbox", () => {
  it("only lists entries for an approved current session and never caches them", async () => {
    const { access, suggestions, deps } = setup();
    await access.save(approveAccess(null, "editor-1", now));
    const response = await handleSuggestionList(deps, request);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toEqual({ suggestions: [] });
    expect(suggestions.list).toHaveBeenCalledOnce();
    await access.save(revokeAccess(approveAccess(null, "editor-1", now), now));
    expect((await handleSuggestionList(deps, request)).status).toBe(403);
    expect(suggestions.list).toHaveBeenCalledOnce();
  });

  it("denies missing sessions and unavailable permissions before accessing the inbox", async () => {
    const { deps, suggestions } = setup();
    expect(
      (
        await handleSuggestionList(
          { ...deps, verifier: { verify: async () => null } },
          request,
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await handleSuggestionList(
          {
            ...deps,
            access: {
              get: async () => {
                throw new Error("down");
              },
            },
          },
          request,
        )
      ).status,
    ).toBe(503);
    expect(suggestions.list).not.toHaveBeenCalled();
  });

  it("authorizes every review, retain and delete and uses the verified identity", async () => {
    const { access, suggestions, deps } = setup();
    await access.save(approveAccess(null, "editor-1", now));
    expect(
      (
        await handleSuggestionAction(
          deps,
          post({ action: "review", id: "s1", userId: "spoof" }),
        )
      ).status,
    ).toBe(200);
    expect(suggestions.markReviewed).toHaveBeenCalledWith(
      "s1",
      "editor-1",
      now,
    );
    expect(
      (
        await handleSuggestionAction(
          deps,
          post({ action: "retain", id: "s1", retained: true }),
        )
      ).status,
    ).toBe(200);
    expect(suggestions.setRetained).toHaveBeenCalledWith("s1", true);
    expect(
      (await handleSuggestionAction(deps, post({ action: "delete", id: "s1" })))
        .status,
    ).toBe(200);
    expect(suggestions.delete).toHaveBeenCalledWith("s1");
    await access.save(revokeAccess(approveAccess(null, "editor-1", now), now));
    expect(
      (await handleSuggestionAction(deps, post({ action: "delete", id: "s1" })))
        .status,
    ).toBe(403);
    expect(suggestions.delete).toHaveBeenCalledOnce();
  });

  it("rejects malformed or invalid actions and surfaces missing or unavailable storage", async () => {
    const { access, suggestions, deps } = setup();
    await access.save(approveAccess(null, "editor-1", now));
    expect(
      (
        await handleSuggestionAction(
          deps,
          new Request(request.url, { method: "POST", body: "{" }),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await handleSuggestionAction(
          deps,
          post({ action: "retain", id: "s1", retained: "yes" }),
        )
      ).status,
    ).toBe(422);
    expect(
      (
        await handleSuggestionAction(
          deps,
          post({ action: "unknown", id: "s1" }),
        )
      ).status,
    ).toBe(422);
    suggestions.delete.mockRejectedValueOnce(
      new PersistenceError("not-found", "missing"),
    );
    expect(
      (await handleSuggestionAction(deps, post({ action: "delete", id: "s1" })))
        .status,
    ).toBe(404);
    suggestions.list.mockRejectedValueOnce(
      new PersistenceError("unavailable", "secret"),
    );
    const response = await handleSuggestionList(deps, request);
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("secret");
  });
});
