import {
  type SuggestionDocument,
  type SuggestionRecord,
  SUGGESTION_RETENTION_MS,
  validateSuggestion,
} from "@clt-coffee/suggestions";
import type { Document, Filter, UpdateFilter } from "mongodb";
import { checkIdentifier } from "../persistence/checks";
import { PersistenceError } from "../persistence/errors";
import { run } from "../persistence/mongo-repositories";

export interface SuggestionCollection {
  find(filter: Filter<SuggestionDocument>): {
    toArray(): Promise<SuggestionDocument[]>;
  };
  updateOne(
    filter: Filter<SuggestionDocument>,
    update: UpdateFilter<SuggestionDocument> | Document[],
  ): Promise<{ matchedCount: number }>;
  deleteOne(
    filter: Filter<SuggestionDocument>,
  ): Promise<{ deletedCount: number }>;
  createIndex(
    specification: Record<string, 1>,
    options: { expireAfterSeconds: number; name: string },
  ): Promise<unknown>;
}

export interface SuggestionRepository {
  list(): Promise<readonly SuggestionRecord[]>;
  markReviewed(id: string, userId: string, now: Date): Promise<void>;
  setRetained(id: string, retained: boolean): Promise<void>;
  delete(id: string): Promise<void>;
}

function validDate(value: unknown): value is Date {
  return value instanceof Date && Number.isFinite(value.getTime());
}

function toRecord(document: SuggestionDocument): SuggestionRecord {
  const validation = validateSuggestion(document);
  if (
    !validation.ok ||
    typeof document._id !== "string" ||
    document._id.trim() === "" ||
    !validDate(document.createdAt) ||
    typeof document.retained !== "boolean" ||
    (document.reviewedAt === null) !== (document.reviewedBy === null) ||
    (document.reviewedAt !== null && !validDate(document.reviewedAt)) ||
    (document.reviewedBy !== null &&
      (typeof document.reviewedBy !== "string" ||
        document.reviewedBy.trim() === "")) ||
    (document.retained && document.expiresAt !== undefined) ||
    (!document.retained &&
      (!validDate(document.expiresAt) ||
        document.expiresAt.getTime() !==
          document.createdAt.getTime() + SUGGESTION_RETENTION_MS))
  ) {
    throw new PersistenceError("validation", "Stored suggestion is invalid.");
  }
  return {
    ...validation.value,
    id: document._id,
    createdAt: document.createdAt.toISOString(),
    reviewedAt: document.reviewedAt?.toISOString() ?? null,
    reviewedBy: document.reviewedBy,
    retained: document.retained,
  };
}

export async function ensureSuggestionIndex(
  collection: SuggestionCollection,
): Promise<void> {
  await run(() =>
    collection.createIndex(
      { expiresAt: 1 },
      { expireAfterSeconds: 0, name: "suggestion-expiry" },
    ),
  );
}

export function createMongoSuggestionRepository(
  collection: SuggestionCollection,
): SuggestionRepository {
  async function update(
    id: string,
    change: UpdateFilter<SuggestionDocument> | Document[],
  ): Promise<void> {
    await run(async () => {
      checkIdentifier(id, "Suggestion ID");
      const result = await collection.updateOne({ _id: id }, change);
      if (result.matchedCount === 0) {
        throw new PersistenceError("not-found", "Suggestion no longer exists.");
      }
    });
  }
  return {
    list: () =>
      run(async () => (await collection.find({}).toArray()).map(toRecord)),
    markReviewed: (id, userId, now) => {
      checkIdentifier(userId, "Admin ID");
      if (!validDate(now)) {
        throw new PersistenceError("validation", "Review time is invalid.");
      }
      return update(id, { $set: { reviewedAt: now, reviewedBy: userId } });
    },
    setRetained: (id, retained) =>
      update(
        id,
        retained
          ? { $set: { retained: true }, $unset: { expiresAt: "" } }
          : [
              {
                $set: {
                  retained: false,
                  expiresAt: { $add: ["$createdAt", SUGGESTION_RETENTION_MS] },
                },
              },
            ],
      ),
    delete: (id) =>
      run(async () => {
        checkIdentifier(id, "Suggestion ID");
        const result = await collection.deleteOne({ _id: id });
        if (result.deletedCount === 0) {
          throw new PersistenceError(
            "not-found",
            "Suggestion no longer exists.",
          );
        }
      }),
  };
}
