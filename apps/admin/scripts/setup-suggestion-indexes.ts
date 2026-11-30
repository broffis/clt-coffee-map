import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";
import { readSuggestionDatabaseConfig } from "@clt-coffee/suggestions";
import { MongoClient } from "mongodb";
import { PersistenceError } from "../src/persistence/errors.ts";
import { setupSuggestionIndexes } from "../src/suggestions/suggestion-indexes.ts";

export async function runSuggestionIndexCommand(
  args: readonly string[],
  env: Readonly<Record<string, string | undefined>>,
): Promise<void> {
  if (args.length > 1 || (args.length === 1 && args[0] !== "--apply")) {
    throw new Error("Usage: pnpm admin:setup-suggestion-indexes [--apply]");
  }
  const config = readSuggestionDatabaseConfig({
    SUGGESTIONS_MONGODB_URI: env.SUGGESTIONS_SETUP_MONGODB_URI,
    SUGGESTIONS_MONGODB_DB_NAME: env.SUGGESTIONS_SETUP_MONGODB_DB_NAME,
  });
  const apply = args[0] === "--apply";
  if (apply) {
    if (!stdin.isTTY || !stdout.isTTY) {
      throw new Error("Applying index setup requires an interactive terminal.");
    }
    const prompt = createInterface({ input: stdin, output: stdout });
    let confirmation: string;
    try {
      confirmation = await prompt.question(
        `Stop submissions and admin inbox writes. Type ${config.databaseName} to create TTL indexes: `,
      );
    } finally {
      prompt.close();
    }
    if (confirmation !== config.databaseName) {
      throw new Error("Confirmation did not match. Nothing was written.");
    }
  }
  const client = new MongoClient(config.uri, {
    serverSelectionTimeoutMS: 8000,
    connectTimeoutMS: 8000,
    socketTimeoutMS: 8000,
    maxPoolSize: 1,
  });
  try {
    await client.connect();
    const db = client.db(config.databaseName);
    await setupSuggestionIndexes(
      db.collection("visitorSuggestions"),
      db.collection("suggestionRateLimits"),
      { apply },
    );
  } finally {
    await client.close();
  }
  console.log(
    apply
      ? "Suggestion TTL indexes created. Remove the temporary setup credentials."
      : "Preflight passed. No indexes were created.",
  );
}

if (import.meta.main) {
  try {
    await runSuggestionIndexCommand(process.argv.slice(2), process.env);
  } catch (error) {
    console.error(
      error instanceof PersistenceError && error.code === "conflict"
        ? error.message
        : "Suggestion index setup failed. Verify configuration and inspect index state before retrying.",
    );
    process.exitCode = 1;
  }
}
