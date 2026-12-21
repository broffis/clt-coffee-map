import type { MongoClient } from "mongodb";
import type { ShopLocation } from "../domain/location";
import type { Shop } from "../domain/shop";
import { PersistenceError } from "../persistence/errors";
import type { ClassificationReviewStore } from "./handler";
import {
  type ClassificationReview,
  prepareLocationConfirmation,
  prepareShopConfirmation,
  StaleClassificationError,
} from "./review";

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

export function createMongoClassificationReviewStore(
  client: MongoClient,
  databaseName: string,
): ClassificationReviewStore {
  const database = client.db(databaseName);
  const shops = database.collection<ShopDocument>("shops");
  const locations = database.collection<LocationDocument>("locations");
  const reviews = database.collection<ReviewDocument>("classificationReviews");

  return {
    async list() {
      try {
        const shopDocs = await shops.find({}).toArray();
        const locationDocs = await locations.find({}).toArray();
        const reviewDocs = await reviews.find({}).toArray();
        return {
          shops: shopDocs.map(({ _id, draft, published }) => ({
            id: _id,
            draft,
            published,
          })),
          locations: locationDocs.map(({ _id, shopId, draft, published }) => ({
            id: _id,
            shopId,
            draft,
            published,
          })),
          reviews: reviewDocs.map(({ kind, id, fingerprint }) => ({
            kind,
            id,
            fingerprint,
          })),
        };
      } catch {
        throw new PersistenceError(
          "unavailable",
          "Classification review data could not be loaded.",
        );
      }
    },
    async confirm(input) {
      const session = client.startSession();
      try {
        await session.withTransaction(async () => {
          let review: ClassificationReview;
          if (input.kind === "shop") {
            const doc = await shops.findOne({ _id: input.id }, { session });
            if (doc === null)
              throw new PersistenceError("not-found", "Shop does not exist.");
            const prepared = prepareShopConfirmation(
              { id: doc._id, draft: doc.draft, published: doc.published },
              input.value,
              input.fingerprint,
            );
            review = prepared.review;
            const result = await shops.updateOne(
              { _id: input.id },
              { $set: { "draft.type": input.value } },
              { session },
            );
            if (result.matchedCount !== 1) throw new StaleClassificationError();
          } else {
            const doc = await locations.findOne({ _id: input.id }, { session });
            if (doc === null)
              throw new PersistenceError(
                "not-found",
                "Location does not exist.",
              );
            const prepared = prepareLocationConfirmation(
              {
                id: doc._id,
                shopId: doc.shopId,
                draft: doc.draft,
                published: doc.published,
              },
              input.value,
              input.fingerprint,
            );
            review = prepared.review;
            const result = await locations.updateOne(
              { _id: input.id },
              { $set: { "draft.format": input.value } },
              { session },
            );
            if (result.matchedCount !== 1) throw new StaleClassificationError();
          }
          await reviews.updateOne(
            { _id: `${review.kind}:${review.id}` },
            { $set: { ...review, reviewerId: input.reviewerId } },
            { session, upsert: true },
          );
        });
      } catch (error) {
        if (
          error instanceof StaleClassificationError ||
          error instanceof PersistenceError
        )
          throw error;
        throw new PersistenceError(
          "unavailable",
          "Classification review could not be saved.",
        );
      } finally {
        await session.endSession();
      }
    },
  };
}
