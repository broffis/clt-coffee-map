import "@tanstack/react-start/server-only";
import type { ShopLocation } from "../domain/location";
import type { Shop } from "../domain/shop";
import { PersistenceError } from "../persistence/errors";
import { readMongoWriteConfig } from "../persistence/mongo-config";
import { createMongoClient } from "../persistence/mongo-connection";
import { commitReviewedBatch } from "./reviewed-import-commit";
import { createMongoImportStore } from "./reviewed-import-mongo";

export async function commitServerImport(
  shops: readonly Shop[],
  locations: readonly ShopLocation[],
): Promise<void> {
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
    await commitReviewedBatch(
      createMongoImportStore(client, config.databaseName),
      shops,
      locations,
    );
  } finally {
    await client.close();
  }
}
