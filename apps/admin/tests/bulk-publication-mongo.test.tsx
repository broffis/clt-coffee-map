import { describe, expect, it, vi } from "vitest";
import { createMongoBulkPublicationStore } from "../src/publication/bulk-publication-mongo";
import { StaleBulkPreviewError } from "../src/publication/bulk-publication";

function setup() {
  const shops = [
    {
      _id: "s1",
      draft: { name: "One", type: "cafe", links: null, sources: null },
      published: null,
    },
  ];
  const locations: object[] = [];
  const bulkWrite = vi.fn(async (operations: unknown[]) => ({
    matchedCount: operations.length,
  }));
  const collection = (name: string) => ({
    find: () => ({
      toArray: async () => (name === "shops" ? shops : locations),
    }),
    bulkWrite,
  });
  const session = {
    withTransaction: vi.fn(async (callback: () => Promise<void>) => callback()),
    endSession: vi.fn(async () => {}),
  };
  const client = {
    db: () => ({ collection }),
    startSession: () => session,
  };
  return {
    shops,
    locations,
    bulkWrite,
    session,
    store: createMongoBulkPublicationStore(client as never, "db"),
  };
}

describe("MongoDB bulk publication store", () => {
  it("uses a transaction and a bulk update for an unchanged preview", async () => {
    const { store, session, bulkWrite } = setup();
    const preview = await store.preview("publish");
    const result = await store.apply("publish", preview.token);
    expect(result.issues).toEqual([]);
    expect(session.withTransaction).toHaveBeenCalledOnce();
    expect(bulkWrite).toHaveBeenCalledOnce();
    expect(bulkWrite).toHaveBeenCalledWith(
      [
        {
          updateOne: {
            filter: { _id: "s1" },
            update: { $set: { published: result.shops[0].published } },
          },
        },
      ],
      { session },
    );
    expect(session.endSession).toHaveBeenCalledOnce();
  });

  it("rejects a stale preview without writes", async () => {
    const { store, shops, bulkWrite } = setup();
    const preview = await store.preview("publish");
    shops[0].draft.name = "Changed";
    await expect(store.apply("publish", preview.token)).rejects.toBeInstanceOf(
      StaleBulkPreviewError,
    );
    expect(bulkWrite).not.toHaveBeenCalled();
  });

  it("does not allow a preview token to be reused for a different action", async () => {
    const { store, bulkWrite } = setup();
    const preview = await store.preview("publish");
    await expect(
      store.apply("unpublish", preview.token),
    ).rejects.toBeInstanceOf(StaleBulkPreviewError);
    expect(bulkWrite).not.toHaveBeenCalled();
  });

  it("performs no writes when drafts are invalid", async () => {
    const { store, shops, bulkWrite } = setup();
    shops[0].draft.name = "";
    const preview = await store.preview("publish");
    const result = await store.apply("publish", preview.token);
    expect(result.issues).toHaveLength(1);
    expect(bulkWrite).not.toHaveBeenCalled();
  });

  it("performs no writes when a draft has an invalid classification", async () => {
    const { store, shops, bulkWrite } = setup();
    shops[0].draft.type = "mobile";
    const preview = await store.preview("publish");
    const result = await store.apply("publish", preview.token);
    expect(result.issues).toEqual(["Shop s1: Choose a valid shop type."]);
    expect(bulkWrite).not.toHaveBeenCalled();
  });

  it("writes location unpublication inside the transaction without touching shops", async () => {
    const { store, locations, bulkWrite, session } = setup();
    locations.push({
      _id: "l1",
      shopId: "s1",
      draft: {},
      published: { type: "cafe" },
    });
    const preview = await store.preview("unpublish");
    const result = await store.apply("unpublish", preview.token);
    expect(result.locations).toHaveLength(1);
    expect(bulkWrite).toHaveBeenCalledExactlyOnceWith(
      [
        {
          updateOne: {
            filter: { _id: "l1" },
            update: { $set: { published: null } },
          },
        },
      ],
      { session },
    );
  });

  it("reports database failures without leaking driver details", async () => {
    const { store, bulkWrite, session } = setup();
    const preview = await store.preview("publish");
    bulkWrite.mockRejectedValueOnce(new Error("sensitive driver detail"));
    await expect(store.apply("publish", preview.token)).rejects.toThrow(
      "Bulk publication transaction could not be confirmed.",
    );
    expect(session.endSession).toHaveBeenCalledOnce();
  });

  it("aborts if a transaction cannot match every planned record", async () => {
    const { store, bulkWrite } = setup();
    const preview = await store.preview("publish");
    bulkWrite.mockResolvedValueOnce({ matchedCount: 0 });
    await expect(store.apply("publish", preview.token)).rejects.toBeInstanceOf(
      StaleBulkPreviewError,
    );
  });
});
