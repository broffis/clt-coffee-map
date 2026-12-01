import { SessionVerificationError } from "../authentication/session";
import type { SessionVerifier } from "../authentication/session";
import { requireRequestPermission } from "../authorization/request";
import { AuthorizationError } from "../authorization/service";
import type { AccessRepository } from "../persistence/access-repository";
import { PersistenceError } from "../persistence/errors";
import type { SuggestionRepository } from "./suggestion-repository";

export interface SuggestionDependencies {
  readonly access: Pick<AccessRepository, "get">;
  readonly verifier: SessionVerifier<Request>;
  readonly suggestions: SuggestionRepository;
  readonly now: () => Date;
}

const headers = { "Cache-Control": "private, no-store" };

function failure(error: unknown): Response {
  if (error instanceof SessionVerificationError) {
    return Response.json(
      { error: "unauthenticated" },
      { status: 401, headers },
    );
  }
  if (error instanceof AuthorizationError) {
    return Response.json(
      { error: error.reason },
      { status: error.reason === "unverifiable" ? 503 : 403, headers },
    );
  }
  if (error instanceof PersistenceError) {
    const status =
      error.code === "not-found"
        ? 404
        : error.code === "validation"
          ? 422
          : 503;
    return Response.json(
      { error: status === 503 ? "unavailable" : error.code },
      { status, headers },
    );
  }
  throw error;
}

export async function handleSuggestionList(
  deps: SuggestionDependencies,
  request: Request,
): Promise<Response> {
  try {
    await requireRequestPermission(
      deps.access,
      deps.verifier,
      request,
      "private:read",
    );
    return Response.json(
      { suggestions: await deps.suggestions.list() },
      { headers },
    );
  } catch (error) {
    return failure(error);
  }
}

export async function handleSuggestionAction(
  deps: SuggestionDependencies,
  request: Request,
): Promise<Response> {
  try {
    const identity = await requireRequestPermission(
      deps.access,
      deps.verifier,
      request,
      "shop:edit",
    );
    let input: unknown;
    try {
      input = await request.json();
    } catch {
      return Response.json({ error: "invalid-json" }, { status: 400, headers });
    }
    if (typeof input !== "object" || input === null || Array.isArray(input)) {
      return Response.json(
        { error: "invalid-action" },
        { status: 422, headers },
      );
    }
    const fields = input as Record<string, unknown>;
    if (typeof fields.id !== "string" || fields.id.trim() === "") {
      return Response.json(
        { error: "invalid-action" },
        { status: 422, headers },
      );
    }
    const id = fields.id.trim();
    if (fields.action === "review") {
      await deps.suggestions.markReviewed(id, identity.userId, deps.now());
    } else if (
      fields.action === "retain" &&
      typeof fields.retained === "boolean"
    ) {
      await deps.suggestions.setRetained(id, fields.retained);
    } else if (fields.action === "delete") {
      await deps.suggestions.delete(id);
    } else {
      return Response.json(
        { error: "invalid-action" },
        { status: 422, headers },
      );
    }
    return Response.json({ ok: true }, { headers });
  } catch (error) {
    return failure(error);
  }
}
