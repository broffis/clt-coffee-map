import {
  type SuggestionRecord,
  validateSuggestion,
} from "@clt-coffee/suggestions";

export type SuggestionAction =
  | { readonly id: string; readonly action: "review" | "delete" }
  | {
      readonly id: string;
      readonly action: "retain";
      readonly retained: boolean;
    };

type Failure = { readonly ok: false; readonly message: string };
export type SuggestionLoadOutcome =
  | { readonly ok: true; readonly suggestions: readonly SuggestionRecord[] }
  | Failure;
export type SuggestionActionOutcome = { readonly ok: true } | Failure;

function failure(status?: number): Failure {
  if (status === 401) {
    return {
      ok: false,
      message: "Your session could not be verified. Please sign in again.",
    };
  }
  if (status === 403) {
    return {
      ok: false,
      message: "This account is not approved for this action.",
    };
  }
  return {
    ok: false,
    message: "Suggestions could not be updated or loaded. Try again.",
  };
}

function isRecord(value: unknown): value is SuggestionRecord {
  if (
    typeof value !== "object" ||
    value === null ||
    !validateSuggestion(value).ok
  ) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "string" &&
    typeof record.createdAt === "string" &&
    (record.reviewedAt === null || typeof record.reviewedAt === "string") &&
    (record.reviewedBy === null || typeof record.reviewedBy === "string") &&
    typeof record.retained === "boolean" &&
    (record.address === null || typeof record.address === "string") &&
    (record.link === null || typeof record.link === "string")
  );
}

export async function loadSuggestionsRequest(
  request: typeof fetch = fetch,
): Promise<SuggestionLoadOutcome> {
  try {
    const response = await request("/api/admin/suggestions", {
      cache: "no-store",
      credentials: "same-origin",
    });
    if (response.status !== 200) return failure(response.status);
    const body: unknown = await response.json();
    if (
      typeof body === "object" &&
      body !== null &&
      "suggestions" in body &&
      Array.isArray(body.suggestions) &&
      body.suggestions.every(isRecord)
    ) {
      return { ok: true, suggestions: body.suggestions };
    }
  } catch {
    return failure();
  }
  return failure();
}

export async function suggestionActionRequest(
  action: SuggestionAction,
  request: typeof fetch = fetch,
): Promise<SuggestionActionOutcome> {
  try {
    const response = await request("/api/admin/suggestions", {
      method: "POST",
      cache: "no-store",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(action),
    });
    if (response.status !== 200) return failure(response.status);
    const body: unknown = await response.json();
    if (
      typeof body === "object" &&
      body !== null &&
      "ok" in body &&
      body.ok === true
    ) {
      return { ok: true };
    }
  } catch {
    return failure();
  }
  return failure();
}
