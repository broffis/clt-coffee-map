import { describe, expect, it, vi } from "vitest";
import { setupSuggestionIndexes } from "../src/suggestions/suggestion-indexes";

function collection(count: number) {
  return {
    countDocuments: vi.fn(async () => count),
    createIndex: vi.fn(async () => "index"),
  };
}

describe("suggestion index setup", () => {
  it("creates TTL indexes only for empty inbox and rate-limit collections", async () => {
    const inbox = collection(0);
    const rate = collection(0);
    await setupSuggestionIndexes(inbox, rate, { apply: true });
    expect(inbox.createIndex).toHaveBeenCalledWith(
      { expiresAt: 1 },
      { expireAfterSeconds: 0, name: "suggestion-expiry" },
    );
    expect(rate.createIndex).toHaveBeenCalledWith(
      { expiresAt: 1 },
      { expireAfterSeconds: 0, name: "suggestion-rate-expiry" },
    );
  });

  it.each([
    [1, 0],
    [0, 1],
  ])(
    "refuses to create any index when either collection contains data",
    async (inboxCount, rateCount) => {
      const inbox = collection(inboxCount);
      const rate = collection(rateCount);
      await expect(
        setupSuggestionIndexes(inbox, rate, { apply: true }),
      ).rejects.toMatchObject({
        code: "conflict",
      });
      expect(inbox.createIndex).not.toHaveBeenCalled();
      expect(rate.createIndex).not.toHaveBeenCalled();
    },
  );

  it("only checks collection state during preflight", async () => {
    const inbox = collection(0);
    const rate = collection(0);
    await setupSuggestionIndexes(inbox, rate, { apply: false });
    expect(inbox.createIndex).not.toHaveBeenCalled();
    expect(rate.createIndex).not.toHaveBeenCalled();
  });
});
