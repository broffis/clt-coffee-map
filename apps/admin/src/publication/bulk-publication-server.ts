import "@tanstack/react-start/server-only";
import { PersistenceError } from "../persistence/errors";
import { readMongoWriteConfig } from "../persistence/mongo-config";
import { createMongoClient } from "../persistence/mongo-connection";
import type { BulkPublicationStore } from "./bulk-publication";
import { createMongoBulkPublicationStore } from "./bulk-publication-mongo";

async function withStore<T>(
  run: (store: BulkPublicationStore) => Promise<T>,
): Promise<T> {
  const config = readMongoWriteConfig(process.env);
  const client = createMongoClient(config.uri);
  try {
    try {
      await client.connect();
    } catch {
      throw new PersistenceError(
        "unavailable",
        "Could not connect to the database.",
      );
    }
    return await run(
      createMongoBulkPublicationStore(client, config.databaseName),
    );
  } finally {
    await client.close();
  }
}

export const serverBulkPublicationStore: BulkPublicationStore = {
  preview: (action) => withStore((store) => store.preview(action)),
  apply: (action, token) => withStore((store) => store.apply(action, token)),
};
