import type { SubmissionOutcome, SuggestionSubmission } from "./SuggestionForm";

export async function submitSuggestionRequest(
  input: SuggestionSubmission,
  request: typeof fetch = fetch,
): Promise<SubmissionOutcome> {
  try {
    const response = await request("/api/suggestions", {
      method: "POST",
      credentials: "omit",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (response.status === 201) {
      const body: unknown = await response.json();
      if (
        typeof body === "object" &&
        body !== null &&
        "ok" in body &&
        body.ok === true
      ) {
        return { ok: true };
      }
    } else if (response.status === 429) {
      return { ok: false, message: "Too many attempts. Try again later." };
    } else if (response.status === 422) {
      return {
        ok: false,
        message: "Please check your details and try again.",
      };
    }
  } catch {
    return {
      ok: false,
      message: "Your suggestion could not be sent. Please try again.",
    };
  }
  return {
    ok: false,
    message: "Your suggestion could not be sent. Please try again.",
  };
}
