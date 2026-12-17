import "@tanstack/react-start/server-only";
import type { Db } from "mongodb";
import { readMongoWriteConfig } from "./mongo-config";
import {
  createMongoClient,
  createMongoConnection,
  type MongoConnection,
} from "./mongo-connection";
import { createMongoRepositories, run } from "./mongo-repositories";
import type { Repositories } from "./repositories";
import { createVerificationRepository } from "./verification-mongo";

let connection: MongoConnection<Db> | undefined;

// Resolved per call so missing credentials surface as a persistence error
// from the handler instead of failing at import time.
export const serverEditorRepositories: Pick<
  Repositories,
  "shops" | "locations"
> = {
  shops: {
    async get(id) {
      return (await repositories()).shops.get(id);
    },
    async list() {
      return (await repositories()).shops.list();
    },
    async save(shop) {
      return (await repositories()).shops.save(shop);
    },
    async delete(id) {
      return (await repositories()).shops.delete(id);
    },
  },
  locations: {
    async get(id) {
      return (await repositories()).locations.get(id);
    },
    async listByShop(shopId) {
      return (await repositories()).locations.listByShop(shopId);
    },
    async save(location) {
      return (await repositories()).locations.save(location);
    },
    async delete(id) {
      return (await repositories()).locations.delete(id);
    },
  },
};

async function repositories(): Promise<Repositories> {
  return createMongoRepositories(await database());
}

async function database(): Promise<Db> {
  connection ??= createMongoConnection(
    readMongoWriteConfig(process.env),
    createMongoClient,
  );
  return connection.getDatabase();
}

export const serverVerificationRepository = createVerificationRepository(
  async (collection, filter) => {
    return run(async () => {
      const document = await (await database())
        .collection<{ _id: string }>(collection)
        .findOne(filter);
      return document !== null;
    });
  },
  async (event) => {
    await run(async () => {
      await (await database())
        .collection<{ _id: string }>("verificationEvents")
        .insertOne(event);
    });
  },
  () => crypto.randomUUID(),
);

export async function listRecentVerifications() {
  return run(async () =>
    (await database())
      .collection("verificationEvents")
      .find({})
      .sort({ recordedAt: -1 })
      .limit(200)
      .toArray(),
  );
}
