import { afterEach, describe, expect, it, vi } from "vitest";
import { submitSuggestionRequest } from "../src/suggestions/suggestion-client";

const suggestion = {
  name: "Cafe One",
  details: "New cafe",
  email: "visitor@example.test",
  address: null,
  link: null,
  company: "",
};

afterEach(() => vi.unstubAllGlobals());

describe("suggestion submission client", () => {
  it("sends the form without credentials and requires a confirmed save", async () => {
    const fetch = vi.fn(async () =>
      Response.json({ ok: true }, { status: 201 }),
    );
    vi.stubGlobal("fetch", fetch);
    expect(await submitSuggestionRequest(suggestion)).toEqual({ ok: true });
    expect(fetch).toHaveBeenCalledWith(
      "/api/suggestions",
      expect.objectContaining({
        method: "POST",
        credentials: "omit",
        body: JSON.stringify(suggestion),
      }),
    );
    fetch.mockResolvedValueOnce(Response.json({ ok: false }, { status: 201 }));
    expect(await submitSuggestionRequest(suggestion)).toMatchObject({
      ok: false,
    });
  });

  it("reports rate limits, validation, storage, and network failures", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    for (const [status, message] of [
      [429, /too many attempts/i],
      [422, /check your details/i],
      [503, /could not be sent/i],
    ] as const) {
      fetch.mockResolvedValueOnce(new Response(null, { status }));
      expect(await submitSuggestionRequest(suggestion)).toMatchObject({
        ok: false,
        message: expect.stringMatching(message),
      });
    }
    fetch.mockRejectedValueOnce(new Error("network"));
    expect(await submitSuggestionRequest(suggestion)).toMatchObject({
      ok: false,
      message: expect.stringMatching(/could not be sent/i),
    });
  });
});
