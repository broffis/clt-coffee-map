import { describe, expect, it } from "vitest";
import { readImportGeography } from "../src/imports/import-geography";

describe("import geography configuration", () => {
  it("uses explicit server-configured region and city relationships", () => {
    expect(
      readImportGeography({
        IMPORT_ALLOWED_GEOGRAPHY: '{"region-a":["city-a","city-b"]}',
      }),
    ).toEqual({ "region-a": ["city-a", "city-b"] });
  });

  it("rejects missing, invalid, or empty geography configuration", () => {
    for (const value of [
      undefined,
      "{",
      "{}",
      '{"region":[]}',
      '{"region":[""]}',
    ]) {
      expect(() =>
        readImportGeography({ IMPORT_ALLOWED_GEOGRAPHY: value }),
      ).toThrow("Import geography configuration is invalid.");
    }
  });
});
