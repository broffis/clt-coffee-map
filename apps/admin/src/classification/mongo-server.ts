import "@tanstack/react-start/server-only";
import { PersistenceError } from "../persistence/errors";
import { readMongoWriteConfig } from "../persistence/mongo-config";
import { createMongoClient } from "../persistence/mongo-connection";
import type { ClassificationReviewStore } from "./handler";
import { createMongoClassificationReviewStore } from "./mongo";

async function withStore<T>(
  run: (store: ClassificationReviewStore) => Promise<T>,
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
      createMongoClassificationReviewStore(client, config.databaseName),
    );
  } finally {
    await client.close();
  }
}

// Temporary one-time migration store. Remove after the classification cutover.
export const serverClassificationReviewStore: ClassificationReviewStore = {
  list: () => withStore((store) => store.list()),
  confirm: (input) => withStore((store) => store.confirm(input)),
};
