import "@tanstack/react-start/server-only";
import {
  readSuggestionDatabaseConfig,
  SuggestionConfigurationError,
  type SuggestionDocument,
} from "@clt-coffee/suggestions";
import type { Db } from "mongodb";
import { PersistenceError } from "../persistence/errors";
import {
  createMongoClient,
  createMongoConnection,
  type MongoConnection,
} from "../persistence/mongo-connection";
import {
  createMongoSuggestionRepository,
  type SuggestionRepository,
} from "./suggestion-repository";

let connection: MongoConnection<Db> | undefined;

async function repository(): Promise<SuggestionRepository> {
  if (connection === undefined) {
    try {
      connection = createMongoConnection(
        readSuggestionDatabaseConfig(process.env),
        createMongoClient,
      );
    } catch (error) {
      if (error instanceof SuggestionConfigurationError) {
        throw new PersistenceError(
          "configuration",
          "Suggestion database configuration is invalid.",
        );
      }
      throw error;
    }
  }
  const db = await connection.getDatabase();
  return createMongoSuggestionRepository(
    db.collection<SuggestionDocument>("visitorSuggestions"),
  );
}

export const serverSuggestionRepository: SuggestionRepository = {
  async list() {
    return (await repository()).list();
  },
  async markReviewed(id, userId, now) {
    return (await repository()).markReviewed(id, userId, now);
  },
  async setRetained(id, retained) {
    return (await repository()).setRetained(id, retained);
  },
  async delete(id) {
    return (await repository()).delete(id);
  },
};
