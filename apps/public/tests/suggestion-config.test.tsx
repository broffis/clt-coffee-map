import { describe, expect, it } from "vitest";
import {
  readSuggestionDatabaseConfig,
  SuggestionConfigurationError,
} from "@clt-coffee/suggestions";

describe("suggestion database configuration", () => {
  it("uses separately configured private inbox credentials", () => {
    expect(
      readSuggestionDatabaseConfig({
        SUGGESTIONS_MONGODB_URI: " mongodb://private.example.test ",
        SUGGESTIONS_MONGODB_DB_NAME: " inbox ",
      }),
    ).toEqual({ uri: "mongodb://private.example.test", databaseName: "inbox" });
  });

  it("rejects missing or invalid settings without exposing secrets", () => {
    for (const env of [
      {},
      {
        SUGGESTIONS_MONGODB_URI: "https://secret",
        SUGGESTIONS_MONGODB_DB_NAME: "inbox",
      },
      { SUGGESTIONS_MONGODB_URI: "mongodb://secret" },
    ]) {
      try {
        readSuggestionDatabaseConfig(env);
        throw new Error("Expected invalid configuration.");
      } catch (error) {
        expect(error).toBeInstanceOf(SuggestionConfigurationError);
        expect(String(error)).not.toContain("secret");
      }
    }
  });
});
