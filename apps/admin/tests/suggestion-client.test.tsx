import { describe, expect, it, vi } from "vitest";
import {
  loadSuggestionsRequest,
  suggestionActionRequest,
} from "../src/suggestions/suggestion-client";

const record = {
  id: "s1",
  name: "Cafe",
  details: "New cafe",
  email: "visitor@example.test",
  address: null,
  link: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  reviewedAt: null,
  reviewedBy: null,
  retained: false,
};

describe("private suggestion client", () => {
  it("loads private records without shared caching", async () => {
    const fetch = vi.fn(async () => Response.json({ suggestions: [record] }));
    expect(await loadSuggestionsRequest(fetch)).toEqual({
      ok: true,
      suggestions: [record],
    });
    expect(fetch).toHaveBeenCalledWith("/api/admin/suggestions", {
      cache: "no-store",
      credentials: "same-origin",
    });
    fetch.mockResolvedValueOnce(Response.json({ suggestions: [{}] }));
    expect(await loadSuggestionsRequest(fetch)).toMatchObject({ ok: false });
  });

  it("requires a confirmed action and reports authorization and network errors", async () => {
    const fetch = vi.fn();
    fetch.mockResolvedValueOnce(Response.json({ ok: true }));
    expect(
      await suggestionActionRequest({ id: "s1", action: "delete" }, fetch),
    ).toEqual({ ok: true });
    expect(fetch).toHaveBeenCalledWith(
      "/api/admin/suggestions",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ id: "s1", action: "delete" }),
        cache: "no-store",
      }),
    );
    for (const [status, message] of [
      [401, /sign in again/i],
      [403, /not approved/i],
      [503, /could not/i],
    ] as const) {
      fetch.mockResolvedValueOnce(new Response(null, { status }));
      expect(await loadSuggestionsRequest(fetch)).toMatchObject({
        ok: false,
        message: expect.stringMatching(message),
      });
    }
    fetch.mockResolvedValueOnce(Response.json({ ok: false }));
    expect(
      await suggestionActionRequest({ id: "s1", action: "review" }, fetch),
    ).toMatchObject({ ok: false });
    fetch.mockRejectedValueOnce(new Error("network"));
    expect(await loadSuggestionsRequest(fetch)).toMatchObject({ ok: false });
  });
});
