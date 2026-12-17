import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  connect: vi.fn(),
  close: vi.fn(),
  commit: vi.fn(),
}));

vi.mock("@tanstack/react-start/server-only", () => ({}));
vi.mock("../src/persistence/mongo-config", () => ({
  readMongoWriteConfig: () => ({
    uri: "mongodb://example",
    databaseName: "test",
  }),
}));
vi.mock("../src/persistence/mongo-connection", () => ({
  createMongoClient: () => ({ connect: mocks.connect, close: mocks.close }),
}));
vi.mock("../src/imports/reviewed-import-mongo", () => ({
  createMongoImportStore: () => ({}),
}));
vi.mock("../src/imports/reviewed-import-commit", () => ({
  commitReviewedBatch: mocks.commit,
}));

import { commitServerImport } from "../src/imports/reviewed-import-server";

describe("server import connection", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("closes the connection after committing", async () => {
    await commitServerImport([], []);
    expect(mocks.connect).toHaveBeenCalledOnce();
    expect(mocks.commit).toHaveBeenCalledOnce();
    expect(mocks.close).toHaveBeenCalledOnce();
  });

  it("sanitizes connection failures and closes the client", async () => {
    mocks.connect.mockRejectedValue(new Error("sensitive connection details"));
    await expect(commitServerImport([], [])).rejects.toMatchObject({
      code: "unavailable",
      message: "Could not connect to the database.",
    });
    expect(mocks.commit).not.toHaveBeenCalled();
    expect(mocks.close).toHaveBeenCalledOnce();
  });

  it("closes the client when committing fails", async () => {
    mocks.commit.mockRejectedValue(new Error("transaction failed"));
    await expect(commitServerImport([], [])).rejects.toThrow(
      "transaction failed",
    );
    expect(mocks.close).toHaveBeenCalledOnce();
  });
});
