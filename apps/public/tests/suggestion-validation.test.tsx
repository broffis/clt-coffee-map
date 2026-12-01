import { describe, expect, it } from "vitest";
import { validateSuggestion } from "@clt-coffee/suggestions";

describe("suggestion validation", () => {
  it("normalizes a valid submission and optional fields", () => {
    expect(
      validateSuggestion({
        name: "  Example Coffee ",
        details: "  New location  ",
        email: " person@example.com ",
        address: "  123 Main Street ",
        link: " https://example.com ",
      }),
    ).toEqual({
      ok: true,
      value: {
        name: "Example Coffee",
        details: "New location",
        email: "person@example.com",
        address: "123 Main Street",
        link: "https://example.com",
      },
    });
    expect(
      validateSuggestion({
        name: "Coffee",
        details: "Update",
        email: "person@example.com",
      }),
    ).toEqual({
      ok: true,
      value: {
        name: "Coffee",
        details: "Update",
        email: "person@example.com",
        address: null,
        link: null,
      },
    });
  });

  it("rejects missing, invalid, and oversized input", () => {
    expect(validateSuggestion(null).ok).toBe(false);
    const result = validateSuggestion({
      name: " ",
      details: "x".repeat(3001),
      email: "not-an-email",
      address: "x".repeat(301),
      link: "http://example.com",
    });
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("Expected validation errors.");
    expect(result.errors).toEqual({
      name: expect.any(String),
      details: expect.any(String),
      email: expect.any(String),
      address: expect.any(String),
      link: expect.any(String),
    });
  });

  it("rejects non-string values and unsafe URLs", () => {
    const result = validateSuggestion({
      name: 7,
      details: "Update",
      email: "person@example.com",
      link: "javascript:alert(1)",
    });
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("Expected validation errors.");
    expect(result.errors.name).toBeDefined();
    expect(result.errors.link).toBeDefined();
  });
});
