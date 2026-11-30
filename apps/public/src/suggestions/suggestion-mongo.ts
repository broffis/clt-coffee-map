import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import type { SuggestionDocument } from "@clt-coffee/suggestions";
import type { Document, Filter } from "mongodb";
import { SubmissionUnavailable } from "./suggestion-handler";

interface IndexInfo {
  readonly key: Document;
  readonly expireAfterSeconds?: number;
  readonly partialFilterExpression?: Document;
  readonly hidden?: boolean;
}

export interface RateDocument {
  readonly _id: string;
  readonly attempts: Date[];
  readonly expiresAt: Date;
}

export interface RateCollection {
  indexes(): Promise<IndexInfo[]>;
  findOneAndUpdate(
    filter: Filter<RateDocument>,
    update: Document[],
    options: {
      upsert: true;
      returnDocument: "after";
      writeConcern: { w: "majority" };
    },
  ): Promise<RateDocument | null>;
}

export interface InboxCollection {
  indexes(): Promise<IndexInfo[]>;
  insertOne(
    document: SuggestionDocument,
    options: { writeConcern: { w: "majority" } },
  ): Promise<{ acknowledged: boolean }>;
}

const WINDOW_MS = 60 * 60 * 1000;
const MAX_ATTEMPTS = 5;

function hasExpiryIndex(indexes: readonly IndexInfo[]): boolean {
  return indexes.some(
    (index) =>
      Object.keys(index.key).length === 1 &&
      index.key.expiresAt === 1 &&
      index.expireAfterSeconds === 0 &&
      index.partialFilterExpression === undefined &&
      index.hidden !== true,
  );
}

function duplicateKey(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}

async function unavailableOnFailure<T>(action: () => Promise<T>): Promise<T> {
  try {
    return await action();
  } catch {
    throw new SubmissionUnavailable();
  }
}

export function identifySuggestionClient(
  request: Request,
  env: Readonly<Record<string, string | undefined>>,
): string {
  const secret = env.SUGGESTIONS_RATE_LIMIT_SECRET ?? "";
  const ip = request.headers.get("x-vercel-forwarded-for")?.trim() ?? "";
  const version = isIP(ip);
  if (
    env.VERCEL !== "1" ||
    env.SUGGESTIONS_TRUSTED_PROXY !== "vercel" ||
    secret.length < 32 ||
    version === 0 ||
    ip.includes("%")
  ) {
    throw new SubmissionUnavailable();
  }
  const canonical = version === 6 ? new URL(`http://[${ip}]/`).hostname : ip;
  return createHmac("sha256", secret).update(canonical).digest("hex");
}

export function createMongoSuggestionStorage(
  rate: RateCollection,
  inbox: InboxCollection,
) {
  async function checkIndex(collection: RateCollection | InboxCollection) {
    if (!hasExpiryIndex(await collection.indexes())) {
      throw new SubmissionUnavailable();
    }
  }

  return {
    async limit(identity: string, now: Date): Promise<boolean> {
      return unavailableOnFailure(async () => {
        await Promise.all([checkIndex(rate), checkIndex(inbox)]);
        const filter = { _id: identity };
        const cutoff = new Date(now.getTime() - WINDOW_MS);
        const update: Document[] = [
          {
            $set: {
              attempts: {
                $slice: [
                  {
                    $concatArrays: [
                      {
                        $filter: {
                          input: { $ifNull: ["$attempts", []] },
                          as: "attempt",
                          cond: { $gt: ["$$attempt", cutoff] },
                        },
                      },
                      [now],
                    ],
                  },
                  -(MAX_ATTEMPTS + 1),
                ],
              },
              expiresAt: new Date(now.getTime() + WINDOW_MS),
            },
          },
        ];
        const options = {
          upsert: true,
          returnDocument: "after",
          writeConcern: { w: "majority" },
        } as const;
        let result: RateDocument | null;
        try {
          result = await rate.findOneAndUpdate(filter, update, options);
        } catch (error) {
          if (!duplicateKey(error)) throw error;
          result = await rate.findOneAndUpdate(filter, update, options);
        }
        if (
          result === null ||
          !Array.isArray(result.attempts) ||
          result.attempts.length === 0 ||
          result.attempts.length > MAX_ATTEMPTS + 1 ||
          !result.attempts.every(
            (attempt) =>
              attempt instanceof Date && Number.isFinite(attempt.getTime()),
          )
        ) {
          throw new SubmissionUnavailable();
        }
        return result.attempts.length <= MAX_ATTEMPTS;
      });
    },
    async save(document: SuggestionDocument): Promise<void> {
      await unavailableOnFailure(async () => {
        await checkIndex(inbox);
        const result = await inbox.insertOne(document, {
          writeConcern: { w: "majority" },
        });
        if (!result.acknowledged) {
          throw new SubmissionUnavailable();
        }
      });
    },
  };
}
