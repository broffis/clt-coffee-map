import { PersistenceError } from "../persistence/errors.ts";

interface IndexCollection {
  createIndex(
    specification: Record<string, 1>,
    options: { expireAfterSeconds: number; name: string },
  ): Promise<unknown>;
}

interface SetupCollection extends IndexCollection {
  countDocuments(filter: Record<string, never>): Promise<number>;
}

export async function ensureSuggestionIndex(
  collection: IndexCollection,
): Promise<void> {
  await collection.createIndex(
    { expiresAt: 1 },
    { expireAfterSeconds: 0, name: "suggestion-expiry" },
  );
}

export async function setupSuggestionIndexes(
  inbox: SetupCollection,
  rate: SetupCollection,
  options: { readonly apply: boolean },
): Promise<void> {
  try {
    const [inboxCount, rateCount] = await Promise.all([
      inbox.countDocuments({}),
      rate.countDocuments({}),
    ]);
    if (inboxCount !== 0 || rateCount !== 0) {
      throw new PersistenceError(
        "conflict",
        "Suggestion collections must be empty before index setup.",
      );
    }
    if (options.apply) {
      await ensureSuggestionIndex(inbox);
      await rate.createIndex(
        { expiresAt: 1 },
        { expireAfterSeconds: 0, name: "suggestion-rate-expiry" },
      );
    }
  } catch (error) {
    if (error instanceof PersistenceError) throw error;
    throw new PersistenceError("unavailable", "Database operation failed.");
  }
}
