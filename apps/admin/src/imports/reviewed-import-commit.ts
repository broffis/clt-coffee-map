import type { ShopLocation } from "../domain/location";
import type { Shop } from "../domain/shop";
import { PersistenceError } from "../persistence/errors";

export interface ImportTransaction {
  reserve(): Promise<void>;
  countShops(): Promise<number>;
  countLocations(): Promise<number>;
  insertShops(shops: readonly Shop[]): Promise<void>;
  insertLocations(locations: readonly ShopLocation[]): Promise<void>;
}

export interface ImportStore {
  transaction(
    run: (transaction: ImportTransaction) => Promise<void>,
  ): Promise<void>;
}

export async function commitReviewedBatch(
  store: ImportStore,
  shops: readonly Shop[],
  locations: readonly ShopLocation[],
): Promise<void> {
  await store.transaction(async (transaction) => {
    await transaction.reserve();
    if (
      (await transaction.countShops()) !== 0 ||
      (await transaction.countLocations()) !== 0
    ) {
      throw new PersistenceError(
        "conflict",
        "Import requires an empty shop database.",
      );
    }
    await transaction.insertShops(shops);
    await transaction.insertLocations(locations);
  });
}
