import {
  type SuggestionDocument,
  SUGGESTION_RETENTION_MS,
  validateSuggestion,
} from "@clt-coffee/suggestions";

export class SubmissionUnavailable extends Error {
  constructor() {
    super("Suggestion submission is unavailable.");
    this.name = "SubmissionUnavailable";
  }
}

export interface SubmissionDependencies {
  readonly identify: (request: Request) => string | null;
  readonly limit: (identity: string, now: Date) => Promise<boolean>;
  readonly save: (suggestion: SuggestionDocument) => Promise<void>;
  readonly now: () => Date;
  readonly newId: () => string;
}

const headers = { "Cache-Control": "private, no-store" };
const MAX_BODY_BYTES = 16 * 1024;

class InvalidBody extends Error {}
class OversizedBody extends Error {}

async function readBody(request: Request): Promise<unknown> {
  if (request.body === null) {
    throw new InvalidBody();
  }
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new OversizedBody();
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    try {
      return JSON.parse(
        new TextDecoder("utf-8", { fatal: true }).decode(bytes),
      );
    } catch {
      throw new InvalidBody();
    }
  } finally {
    reader.releaseLock();
  }
}

export async function handleSuggestionSubmission(
  deps: SubmissionDependencies,
  request: Request,
): Promise<Response> {
  try {
    const identity = deps.identify(request);
    if (identity === null) {
      throw new SubmissionUnavailable();
    }
    const now = deps.now();
    if (!(await deps.limit(identity, now))) {
      return Response.json({ error: "rate-limited" }, { status: 429, headers });
    }
    const input = await readBody(request);
    if (typeof input !== "object" || input === null || Array.isArray(input)) {
      return Response.json({ error: "invalid" }, { status: 422, headers });
    }
    const fields = input as Record<string, unknown>;
    if (
      fields.company !== undefined &&
      (typeof fields.company !== "string" || fields.company.trim() !== "")
    ) {
      return Response.json({ error: "invalid" }, { status: 422, headers });
    }
    const result = validateSuggestion(input);
    if (!result.ok) {
      return Response.json(
        { error: "invalid", errors: result.errors },
        { status: 422, headers },
      );
    }
    await deps.save({
      ...result.value,
      _id: deps.newId(),
      createdAt: now,
      reviewedAt: null,
      reviewedBy: null,
      retained: false,
      expiresAt: new Date(now.getTime() + SUGGESTION_RETENTION_MS),
    });
    return Response.json({ ok: true }, { status: 201, headers });
  } catch (error) {
    if (error instanceof InvalidBody) {
      return Response.json({ error: "invalid-json" }, { status: 400, headers });
    }
    if (error instanceof OversizedBody) {
      return Response.json({ error: "too-large" }, { status: 413, headers });
    }
    if (error instanceof SubmissionUnavailable) {
      return Response.json({ error: "unavailable" }, { status: 503, headers });
    }
    throw error;
  }
}
