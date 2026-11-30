import { describe, expect, it, vi } from "vitest";
import {
  handleSuggestionSubmission,
  SubmissionUnavailable,
} from "../src/suggestions/suggestion-handler";

const now = new Date("2026-11-30T12:00:00Z");
const valid = {
  name: "Example Coffee",
  details: "A new cafe",
  email: "person@example.test",
  address: "",
  link: "",
  company: "",
};

function request(body: unknown) {
  return new Request("https://coffee.example.test/api/suggestions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function setup() {
  const limit = vi.fn(async () => true);
  const save = vi.fn(async () => {});
  return {
    limit,
    save,
    deps: {
      identify: () => "private-client-identity",
      limit,
      save,
      now: () => now,
      newId: () => "suggestion-1",
    },
  };
}

describe("public suggestion submission", () => {
  it("reports success only after persistence with a 30-day expiry", async () => {
    const { deps, save } = setup();
    const response = await handleSuggestionSubmission(deps, request(valid));
    expect(response.status).toBe(201);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(save).toHaveBeenCalledWith({
      _id: "suggestion-1",
      name: valid.name,
      details: valid.details,
      email: valid.email,
      address: null,
      link: null,
      createdAt: now,
      reviewedAt: null,
      reviewedBy: null,
      retained: false,
      expiresAt: new Date("2026-12-30T12:00:00Z"),
    });
  });

  it("rejects invalid input and filled honeypots without saving", async () => {
    const { deps, save, limit } = setup();
    expect(
      (
        await handleSuggestionSubmission(
          deps,
          request({ ...valid, email: "bad" }),
        )
      ).status,
    ).toBe(422);
    expect(
      (
        await handleSuggestionSubmission(
          deps,
          request({ ...valid, company: "spam" }),
        )
      ).status,
    ).toBe(422);
    expect(limit).toHaveBeenCalledTimes(2);
    expect(save).not.toHaveBeenCalled();
  });

  it("fails closed for missing identity, rate limits and service failures", async () => {
    const { deps, limit, save } = setup();
    expect(
      (
        await handleSuggestionSubmission(
          { ...deps, identify: () => null },
          request(valid),
        )
      ).status,
    ).toBe(503);
    expect(limit).not.toHaveBeenCalled();
    limit.mockResolvedValueOnce(false);
    expect(
      (await handleSuggestionSubmission(deps, request(valid))).status,
    ).toBe(429);
    limit.mockRejectedValueOnce(new SubmissionUnavailable());
    expect(
      (await handleSuggestionSubmission(deps, request(valid))).status,
    ).toBe(503);
    save.mockRejectedValueOnce(new SubmissionUnavailable());
    expect(
      (await handleSuggestionSubmission(deps, request(valid))).status,
    ).toBe(503);
  });

  it("rejects malformed or oversized bodies without saving", async () => {
    const { deps, save } = setup();
    expect(
      (
        await handleSuggestionSubmission(
          deps,
          new Request("https://coffee.example.test/api/suggestions", {
            method: "POST",
            body: "{",
          }),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await handleSuggestionSubmission(
          deps,
          request({ ...valid, details: "x".repeat(20000) }),
        )
      ).status,
    ).toBe(413);
    expect(save).not.toHaveBeenCalled();
  });
});
