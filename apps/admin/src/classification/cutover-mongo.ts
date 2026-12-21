import { createHash } from "node:crypto";
import type { ClientSession, MongoClient } from "mongodb";
import type { ShopLocation } from "../domain/location";
import type { Shop } from "../domain/shop";
import { PersistenceError } from "../persistence/errors";
import type {
  ClassificationCutoverPlan,
  ClassificationCutoverStore,
} from "./cutover";
import { StaleClassificationPreviewError } from "./cutover";
import { type ClassificationReview, planClassificationCutover } from "./review";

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
type ReviewDocument = ClassificationReview & {
  _id: string;
  reviewerId: string;
};

export function createMongoClassificationCutoverStore(
  client: MongoClient,
  databaseName: string,
): ClassificationCutoverStore {
  const database = client.db(databaseName);
  const shops = database.collection<ShopDocument>("shops");
  const locations = database.collection<LocationDocument>("locations");
  const reviews = database.collection<ReviewDocument>("classificationReviews");

  async function readPlan(
    session?: ClientSession,
  ): Promise<ClassificationCutoverPlan> {
    const options = session === undefined ? {} : { session };
    const shopDocs = await shops.find({}, options).toArray();
    const locationDocs = await locations.find({}, options).toArray();
    const reviewDocs = await reviews.find({}, options).toArray();
    shopDocs.sort((a, b) => a._id.localeCompare(b._id));
    locationDocs.sort((a, b) => a._id.localeCompare(b._id));
    reviewDocs.sort((a, b) =>
      `${a.kind}:${a.id}`.localeCompare(`${b.kind}:${b.id}`),
    );
    const shopRecords = shopDocs.map(({ _id, draft, published }) => ({
      id: _id,
      draft,
      published,
    }));
    const locationRecords = locationDocs.map(
      ({ _id, shopId, draft, published }) => ({
        id: _id,
        shopId,
        draft,
        published,
      }),
    );
    const reviewRecords = reviewDocs.map(({ kind, id, fingerprint }) => ({
      kind,
      id,
      fingerprint,
    }));
    const planned = planClassificationCutover(
      shopRecords,
      locationRecords,
      reviewRecords,
    );
    const token = createHash("sha256")
      .update(JSON.stringify({ shopDocs, locationDocs, reviewDocs }))
      .digest("hex");
    return { ...planned, token };
  }

  return {
    async preview() {
      try {
        return await readPlan();
      } catch (error) {
        if (error instanceof PersistenceError) throw error;
        throw new PersistenceError(
          "unavailable",
          "Classification cutover preview failed.",
        );
      }
    },
    async apply(token) {
      const session = client.startSession();
      try {
        return await session.withTransaction(async () => {
          const plan = await readPlan(session);
          if (plan.token !== token) throw new StaleClassificationPreviewError();
          if (plan.issues.length > 0) return plan;
          const publishedShops = plan.shops.filter(
            (shop) => shop.published !== null,
          );
          const publishedLocations = plan.locations.filter(
            (location) => location.published !== null,
          );
          if (publishedShops.length > 0) {
            const result = await shops.bulkWrite(
              publishedShops.map((shop) => ({
                updateOne: {
                  filter: { _id: shop.id },
                  update: { $set: { "published.type": shop.draft.type } },
                },
              })),
              { session },
            );
            if (result.matchedCount !== publishedShops.length)
              throw new StaleClassificationPreviewError();
          }
          if (publishedLocations.length > 0) {
            const result = await locations.bulkWrite(
              publishedLocations.map((location) => ({
                updateOne: {
                  filter: { _id: location.id },
                  update: {
                    $set: { "published.format": location.draft.format },
                  },
                },
              })),
              { session },
            );
            if (result.matchedCount !== publishedLocations.length)
              throw new StaleClassificationPreviewError();
          }
          return plan;
        });
      } catch (error) {
        if (
          error instanceof StaleClassificationPreviewError ||
          error instanceof PersistenceError
        )
          throw error;
        throw new PersistenceError(
          "unavailable",
          "Classification cutover transaction could not be confirmed.",
        );
      } finally {
        await session.endSession();
      }
    },
  };
}
