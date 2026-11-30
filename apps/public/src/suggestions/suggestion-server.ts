import "@tanstack/react-start/server-only";
import {
  readSuggestionDatabaseConfig,
  type SuggestionDocument,
} from "@clt-coffee/suggestions";
import { type Db, MongoClient } from "mongodb";
import {
  type SubmissionDependencies,
  SubmissionUnavailable,
} from "./suggestion-handler";
import {
  createMongoSuggestionStorage,
  identifySuggestionClient,
  type RateDocument,
} from "./suggestion-mongo";

let database: Promise<Db> | null = null;

async function getDatabase(): Promise<Db> {
  if (database === null) {
    try {
      const config = readSuggestionDatabaseConfig(process.env);
      const client = new MongoClient(config.uri);
      database = client.connect().then(
        () => client.db(config.databaseName),
        async () => {
          database = null;
          await client.close().catch(() => undefined);
          throw new SubmissionUnavailable();
        },
      );
    } catch {
      throw new SubmissionUnavailable();
    }
  }
  return database;
}

async function storage() {
  const db = await getDatabase();
  return createMongoSuggestionStorage(
    db.collection<RateDocument>("suggestionRateLimits"),
    db.collection<SuggestionDocument>("visitorSuggestions"),
  );
}

export const serverSuggestionDependencies: SubmissionDependencies = {
  identify: (request) => identifySuggestionClient(request, process.env),
  limit: async (identity, now) => (await storage()).limit(identity, now),
  save: async (suggestion) => (await storage()).save(suggestion),
  now: () => new Date(),
  newId: () => crypto.randomUUID(),
};
