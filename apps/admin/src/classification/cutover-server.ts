import "@tanstack/react-start/server-only";
import { PersistenceError } from "../persistence/errors";
import { readMongoWriteConfig } from "../persistence/mongo-config";
import { createMongoClient } from "../persistence/mongo-connection";
import type { ClassificationCutoverStore } from "./cutover";
import { createMongoClassificationCutoverStore } from "./cutover-mongo";

async function withStore<T>(
  run: (store: ClassificationCutoverStore) => Promise<T>,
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
      createMongoClassificationCutoverStore(client, config.databaseName),
    );
  } finally {
    await client.close();
  }
}

// Temporary one-time migration store. Remove after cutover.
export const serverClassificationCutoverStore: ClassificationCutoverStore = {
  preview: () => withStore((store) => store.preview()),
  apply: (token) => withStore((store) => store.apply(token)),
};
