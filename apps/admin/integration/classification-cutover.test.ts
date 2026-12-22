import { spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { isAbsolute, join } from "node:path";
import { MongoClient, type CommandStartedEvent, type Db } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { StaleClassificationPreviewError } from "../src/classification/cutover";
import { createMongoClassificationCutoverStore } from "../src/classification/cutover-mongo";
import { createMongoClassificationReviewStore } from "../src/classification/mongo";
import { classificationFingerprint } from "../src/classification/review";
import type { ShopLocation } from "../src/domain/location";
import type { Shop } from "../src/domain/shop";
import { createMongoRepositories } from "../src/persistence/mongo-repositories";
import { exportSnapshot, importSnapshot } from "../src/persistence/snapshot";

let server: ChildProcess | undefined;
let directory: string | undefined;
let client: MongoClient | undefined;

async function availablePort(): Promise<number> {
  const listener = createServer();
  await new Promise<void>((resolve, reject) => {
    listener.once("error", reject);
    listener.listen(0, "127.0.0.1", resolve);
  });
  const address = listener.address();
  if (address === null || typeof address === "string") {
    throw new Error("Could not allocate a loopback port.");
  }
  await new Promise<void>((resolve, reject) =>
    listener.close((error) => (error ? reject(error) : resolve())),
  );
  return address.port;
}

async function connectToOwnServer(
  port: number,
  dataPath: string,
  replicaSet: string,
): Promise<MongoClient> {
  const uri = `mongodb://127.0.0.1:${port}/?directConnection=true&serverSelectionTimeoutMS=500`;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (
      server === undefined ||
      server.exitCode !== null ||
      server.signalCode !== null
    ) {
      throw new Error("Temporary MongoDB server exited before becoming ready.");
    }
    const candidate = new MongoClient(uri, { monitorCommands: true });
    try {
      await candidate.connect();
    } catch {
      await candidate.close();
      await new Promise((resolve) => setTimeout(resolve, 250));
      continue;
    }
    try {
      const admin = candidate.db("admin");
      const options = await admin.command({ getCmdLineOpts: 1 });
      if (
        options.parsed.storage?.dbPath !== dataPath ||
        options.parsed.replication?.replSet !== replicaSet
      ) {
        throw new Error("Server identity mismatch; refusing to initialize it.");
      }
      await admin.command({
        replSetInitiate: {
          _id: replicaSet,
          members: [{ _id: 0, host: `127.0.0.1:${port}` }],
        },
      });
      for (let election = 0; election < 60; election += 1) {
        if ((await admin.command({ hello: 1 })).isWritablePrimary)
          return candidate;
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      throw new Error("Temporary replica set did not elect a primary.");
    } catch (error) {
      await candidate.close();
      throw error;
    }
  }
  throw new Error("Temporary MongoDB server did not become ready.");
}

beforeAll(async () => {
  const executable = process.env.MONGOD_BIN;
  if (!executable || !isAbsolute(executable)) {
    throw new Error(
      "Set MONGOD_BIN to the absolute path of a mongod executable.",
    );
  }
  directory = await mkdtemp(join(tmpdir(), "clt-classification-test-"));
  const dataPath = join(directory, "data");
  await mkdir(dataPath);
  const port = await availablePort();
  const replicaSet = `clt_test_${randomUUID().replaceAll("-", "")}`;
  server = spawn(
    executable,
    [
      "--dbpath",
      dataPath,
      "--bind_ip",
      "127.0.0.1",
      "--port",
      String(port),
      "--replSet",
      replicaSet,
      "--nounixsocket",
      "--logpath",
      join(directory, "mongod.log"),
    ],
    { stdio: "ignore" },
  );
  try {
    await once(server, "spawn");
  } catch (error) {
    server = undefined;
    throw error;
  }
  client = await connectToOwnServer(port, dataPath, replicaSet);
});

afterAll(async () => {
  await client?.close();
  if (server && server.exitCode === null && server.signalCode === null) {
    const exited = once(server, "exit");
    server.kill("SIGTERM");
    await exited;
  }
  if (directory !== undefined) {
    await rm(directory, { recursive: true, force: true });
  }
});

function database(): { client: MongoClient; db: Db } {
  if (client === undefined)
    throw new Error("Temporary MongoDB is unavailable.");
  return {
    client,
    db: client.db(`classification_${randomUUID().replaceAll("-", "")}`),
  };
}

const publishedShop: Shop = {
  id: "shop-published",
  draft: { name: "Unpublished shop edit", links: null, sources: null },
  published: { name: "Public shop", links: null, sources: null },
};
const draftShop: Shop = {
  id: "shop-draft",
  draft: { name: "Draft-only shop", links: null, sources: null },
  published: null,
};
const locationDetails: ShopLocation["draft"] = {
  regionId: "region",
  cityId: "city",
  neighborhoodId: null,
  type: "mobile coffee",
  coordinates: null,
  address: null,
  links: null,
  hoursInfoUrl: null,
  regularHours: null,
  roasters: null,
  coffeeOptions: null,
  nonCoffeeDrinks: null,
  food: null,
  sources: null,
};
const publishedLocation: ShopLocation = {
  id: "location-published",
  shopId: publishedShop.id,
  draft: { ...locationDetails, cityId: "draft-city" },
  published: locationDetails,
};
const draftLocation: ShopLocation = {
  id: "location-draft",
  shopId: publishedShop.id,
  draft: locationDetails,
  published: null,
};

async function seed(db: Db) {
  const repositories = createMongoRepositories(db);
  await repositories.shops.save(publishedShop);
  await repositories.shops.save(draftShop);
  await repositories.locations.save(publishedLocation);
  await repositories.locations.save(draftLocation);
  return repositories;
}

async function confirmAll(client: MongoClient, db: Db) {
  const review = createMongoClassificationReviewStore(client, db.databaseName);
  const records = await review.list();
  for (const shop of records.shops) {
    await review.confirm({
      kind: "shop",
      id: shop.id,
      value: shop.id === publishedShop.id ? "roaster" : "cafe",
      fingerprint: classificationFingerprint(shop),
      reviewerId: "synthetic-editor",
    });
  }
  for (const location of records.locations) {
    await review.confirm({
      kind: "location",
      id: location.id,
      value: "mobile",
      fingerprint: classificationFingerprint(location),
      reviewerId: "synthetic-editor",
    });
  }
}

describe("real MongoDB classification cutover", () => {
  it("rolls back a review when its confirmation write fails", async () => {
    const { client, db } = database();
    const repositories = await seed(db);
    await db.createCollection("classificationReviews");
    await db.command({
      collMod: "classificationReviews",
      validator: { _id: { $exists: false } },
      validationLevel: "strict",
    });
    const review = createMongoClassificationReviewStore(
      client,
      db.databaseName,
    );
    const original = await repositories.shops.get(publishedShop.id);
    if (original === null) throw new Error("Missing synthetic shop.");
    await expect(
      review.confirm({
        kind: "shop",
        id: original.id,
        value: "roaster",
        fingerprint: classificationFingerprint(original),
        reviewerId: "synthetic-editor",
      }),
    ).rejects.toThrow("Classification review could not be saved.");
    expect(await repositories.shops.get(original.id)).toEqual(original);
    expect(await db.collection("classificationReviews").countDocuments()).toBe(
      0,
    );
  });

  it("aborts both collections after a late failure, then safely retries", async () => {
    const { client, db } = database();
    const repositories = await seed(db);
    await confirmAll(client, db);
    const before = await exportSnapshot(repositories);
    const store = createMongoClassificationCutoverStore(
      client,
      db.databaseName,
    );
    const preview = await store.preview();
    expect(preview.issues).toEqual([]);
    await db.command({
      collMod: "locations",
      validator: { "published.format": { $exists: false } },
      validationLevel: "strict",
    });
    const commands: string[] = [];
    const observe = (event: CommandStartedEvent) => {
      if (
        event.commandName === "update" &&
        event.command.autocommit === false
      ) {
        commands.push(event.command.update);
      } else if (event.commandName === "abortTransaction") {
        commands.push("abortTransaction");
      }
    };
    client.on("commandStarted", observe);
    try {
      await expect(store.apply(preview.token)).rejects.toThrow(
        "Classification cutover transaction could not be confirmed.",
      );
    } finally {
      client.off("commandStarted", observe);
    }
    expect(commands).toEqual(["shops", "locations", "abortTransaction"]);
    expect(await exportSnapshot(repositories)).toEqual(before);
    await db.command({ collMod: "locations", validator: {} });
    expect((await store.apply(preview.token)).issues).toEqual([]);
    const after = await exportSnapshot(repositories);
    expect(after.shops.find((shop) => shop.id === publishedShop.id)).toEqual({
      ...before.shops.find((shop) => shop.id === publishedShop.id),
      published: { ...publishedShop.published, type: "roaster" },
    });
    expect(
      after.locations.find((location) => location.id === publishedLocation.id),
    ).toEqual({
      ...before.locations.find(
        (location) => location.id === publishedLocation.id,
      ),
      published: { ...publishedLocation.published, format: "mobile" },
    });
    expect(
      after.shops.find((shop) => shop.id === draftShop.id)?.published,
    ).toBeNull();
    expect(
      after.locations.find((location) => location.id === draftLocation.id)
        ?.published,
    ).toBeNull();
    await expect(store.apply(preview.token)).rejects.toBeInstanceOf(
      StaleClassificationPreviewError,
    );
    expect(await exportSnapshot(repositories)).toEqual(after);
    expect((await store.preview()).issues).toEqual(
      expect.arrayContaining([
        { kind: "shop", id: publishedShop.id, reason: "stale" },
        { kind: "location", id: publishedLocation.id, reason: "stale" },
      ]),
    );
  });

  it("rejects a stale preview without changing records", async () => {
    const { client, db } = database();
    const repositories = await seed(db);
    await confirmAll(client, db);
    const store = createMongoClassificationCutoverStore(
      client,
      db.databaseName,
    );
    const preview = await store.preview();
    await db
      .collection<{ _id: string; draft: Shop["draft"] }>("shops")
      .updateOne(
        { _id: publishedShop.id },
        { $set: { "draft.name": "Changed after preview" } },
      );
    const changed = await exportSnapshot(repositories);
    await expect(store.apply(preview.token)).rejects.toBeInstanceOf(
      StaleClassificationPreviewError,
    );
    expect(await exportSnapshot(repositories)).toEqual(changed);
  });

  it("restores synthetic records and review metadata to a fresh database", async () => {
    const { client, db } = database();
    const repositories = await seed(db);
    await confirmAll(client, db);
    const backup = await exportSnapshot(repositories);
    const reviews = await db
      .collection("classificationReviews")
      .find()
      .toArray();
    const store = createMongoClassificationCutoverStore(
      client,
      db.databaseName,
    );
    const preview = await store.preview();
    expect((await store.apply(preview.token)).issues).toEqual([]);

    const target = database().db;
    const restored = createMongoRepositories(target);
    await importSnapshot(restored, structuredClone(backup));
    await target.collection("classificationReviews").insertMany(reviews);
    expect(await exportSnapshot(restored)).toEqual(backup);
    expect(
      await target
        .collection("classificationReviews")
        .find()
        .sort({ _id: 1 })
        .toArray(),
    ).toEqual(
      [...reviews].sort((a, b) => String(a._id).localeCompare(String(b._id))),
    );
    const restoredPlan = await createMongoClassificationCutoverStore(
      client,
      target.databaseName,
    ).preview();
    expect(restoredPlan.issues).toEqual([]);
    await expect(importSnapshot(restored, backup)).rejects.toThrow(
      "Import requires an empty database.",
    );
  });
});
