import type { MongoClient } from "mongodb";
import type { ShopLocation } from "../domain/location";
import type { Shop } from "../domain/shop";
import { PersistenceError } from "../persistence/errors";
import type { ImportStore } from "./reviewed-import-commit";

export function createMongoImportStore(
  client: MongoClient,
  databaseName: string,
): ImportStore {
  return {
    async transaction(run) {
      const session = client.startSession();
      const database = client.db(databaseName);
      const batches = database.collection<{
        _id: string;
        createdAt: Date;
      }>("importBatches");
      const shops = database.collection<{
        _id: string;
        draft: Shop["draft"];
        published: Shop["published"];
      }>("shops");
      const locations = database.collection<{
        _id: string;
        shopId: string;
        draft: ShopLocation["draft"];
        published: ShopLocation["published"];
      }>("locations");
      try {
        await session.withTransaction(async () => {
          await run({
            async reserve() {
              await batches.insertOne(
                { _id: "initial-curated-import", createdAt: new Date() },
                { session },
              );
            },
            countShops: () => shops.countDocuments({}, { session }),
            countLocations: () => locations.countDocuments({}, { session }),
            async insertShops(values) {
              if (values.length > 0) {
                await shops.insertMany(
                  values.map(({ id, draft, published }) => ({
                    _id: id,
                    draft,
                    published,
                  })),
                  { session },
                );
              }
            },
            async insertLocations(values) {
              if (values.length > 0) {
                await locations.insertMany(
                  values.map(({ id, shopId, draft, published }) => ({
                    _id: id,
                    shopId,
                    draft,
                    published,
                  })),
                  { session },
                );
              }
            },
          });
        });
      } catch (error) {
        if (error instanceof PersistenceError) throw error;
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === 11000
        ) {
          throw new PersistenceError(
            "conflict",
            "The initial import has already been completed or is in progress.",
          );
        }
        throw new PersistenceError("unavailable", "Import transaction failed.");
      } finally {
        await session.endSession();
      }
    },
  };
}
