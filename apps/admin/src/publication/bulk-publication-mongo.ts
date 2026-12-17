import { createHash } from "node:crypto";
import type { ClientSession, MongoClient } from "mongodb";
import type { ShopLocation } from "../domain/location";
import type { Shop } from "../domain/shop";
import { PersistenceError } from "../persistence/errors";
import {
  type BulkAction,
  type BulkPlan,
  type BulkPublicationStore,
  planBulkPublication,
  StaleBulkPreviewError,
} from "./bulk-publication";

type ShopDocument = {
  _id: string;
  draft: Shop["draft"];
  published: Shop["published"];
};
type LocationDocument = {
  _id: string;
  shopId: string;
  draft: ShopLocation["draft"];
  published: ShopLocation["published"];
};

export function createMongoBulkPublicationStore(
  client: MongoClient,
  databaseName: string,
): BulkPublicationStore {
  const database = client.db(databaseName);
  const shopCollection = database.collection<ShopDocument>("shops");
  const locationCollection = database.collection<LocationDocument>("locations");

  async function readPlan(
    action: BulkAction,
    session?: ClientSession,
  ): Promise<BulkPlan> {
    const options = session === undefined ? {} : { session };
    const shopDocs = await shopCollection.find({}, options).toArray();
    const locationDocs = await locationCollection.find({}, options).toArray();
    shopDocs.sort((a, b) => a._id.localeCompare(b._id));
    locationDocs.sort((a, b) => a._id.localeCompare(b._id));
    const token = createHash("sha256")
      .update(JSON.stringify({ action, shopDocs, locationDocs }))
      .digest("hex");
    const shops = shopDocs.map(({ _id, draft, published }) => ({
      id: _id,
      draft,
      published,
    }));
    const locations = locationDocs.map(({ _id, shopId, draft, published }) => ({
      id: _id,
      shopId,
      draft,
      published,
    }));
    return { ...planBulkPublication(action, shops, locations), token };
  }

  return {
    async preview(action) {
      try {
        return await readPlan(action);
      } catch (error) {
        if (error instanceof PersistenceError) throw error;
        throw new PersistenceError(
          "unavailable",
          "Bulk publication preview failed.",
        );
      }
    },
    async apply(action, token) {
      const session = client.startSession();
      try {
        return await session.withTransaction(async () => {
          const plan = await readPlan(action, session);
          if (plan.token !== token) throw new StaleBulkPreviewError();
          if (plan.issues.length > 0) return plan;
          if (plan.shops.length > 0) {
            const result = await shopCollection.bulkWrite(
              plan.shops.map(({ id, published }) => ({
                updateOne: {
                  filter: { _id: id },
                  update: { $set: { published } },
                },
              })),
              { session },
            );
            if (result.matchedCount !== plan.shops.length)
              throw new StaleBulkPreviewError();
          }
          if (plan.locations.length > 0) {
            const result = await locationCollection.bulkWrite(
              plan.locations.map(({ id, published }) => ({
                updateOne: {
                  filter: { _id: id },
                  update: { $set: { published } },
                },
              })),
              { session },
            );
            if (result.matchedCount !== plan.locations.length)
              throw new StaleBulkPreviewError();
          }
          return plan;
        });
      } catch (error) {
        if (
          error instanceof StaleBulkPreviewError ||
          error instanceof PersistenceError
        )
          throw error;
        throw new PersistenceError(
          "unavailable",
          "Bulk publication transaction could not be confirmed.",
        );
      } finally {
        await session.endSession();
      }
    },
  };
}
