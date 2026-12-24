import "@tanstack/react-start/server-only";
import { MongoClient } from "mongodb";
import {
  createPublicMongoReader,
  type PublicMongoDatabase,
  PublicReadError,
  type PublicShopReader,
} from "./public-reader";

interface PublicMongoConfig {
  readonly uri: string;
  readonly databaseName: string;
}

function readConfig(
  env: Readonly<Record<string, string | undefined>>,
): PublicMongoConfig {
  const uri = env.MONGODB_URI?.trim() ?? "";
  const databaseName = env.MONGODB_DB_NAME?.trim() ?? "";
  if (uri === "" || databaseName === "") {
    throw new PublicReadError();
  }
  if (!/^mongodb(\+srv)?:\/\//.test(uri)) {
    throw new PublicReadError();
  }
  return { uri, databaseName };
}

let database: Promise<PublicMongoDatabase> | null = null;

async function getDatabase(): Promise<PublicMongoDatabase> {
  if (database === null) {
    const config = readConfig(process.env);
    const client = new MongoClient(config.uri);
    database = client.connect().then(
      () => client.db(config.databaseName) as unknown as PublicMongoDatabase,
      async () => {
        database = null;
        await client.close().catch(() => undefined);
        throw new PublicReadError();
      },
    );
  }
  return database;
}

async function withDatabase<T>(
  read: (database: PublicMongoDatabase) => Promise<T>,
): Promise<T> {
  // TanStack Start sets this while prerendering pages during a build.
  if (process.env.TSS_PRERENDERING !== "true") {
    return read(await getDatabase());
  }

  const config = readConfig(process.env);
  const client = new MongoClient(config.uri);
  try {
    await client.connect();
    return await read(
      client.db(config.databaseName) as unknown as PublicMongoDatabase,
    );
  } finally {
    await client.close();
  }
}

export const serverPublicShopReader: PublicShopReader = {
  async get(shopId) {
    try {
      return await withDatabase((db) =>
        createPublicMongoReader(db).get(shopId),
      );
    } catch (error) {
      if (error instanceof PublicReadError) {
        throw error;
      }
      throw new PublicReadError();
    }
  },
  async list() {
    try {
      return await withDatabase((db) => createPublicMongoReader(db).list());
    } catch (error) {
      if (error instanceof PublicReadError) {
        throw error;
      }
      throw new PublicReadError();
    }
  },
};
