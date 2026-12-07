import { requireRequestPermission } from "../authorization/request";
import { editorHeaders, respondToEditorError } from "../editor/editor-response";
import { PersistenceError } from "../persistence/errors";
import {
  importReviewed,
  type ReviewedImportDependencies,
} from "./reviewed-import-service";

const MAX_BYTES = 1_000_000;

async function readBody(request: Request): Promise<string | null> {
  if (request.body === null) return "";
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let body = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return body + decoder.decode();
      bytes += value.byteLength;
      if (bytes > MAX_BYTES) {
        await reader.cancel();
        return null;
      }
      body += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

export async function handleReviewedImport(
  deps: ReviewedImportDependencies,
  request: Request,
): Promise<Response> {
  try {
    await requireRequestPermission(
      deps.access,
      deps.verifier,
      request,
      "shop:edit",
    );
    const body = await readBody(request);
    if (body === null) {
      return Response.json(
        { error: "too-large" },
        { status: 413, headers: editorHeaders },
      );
    }
    let input: unknown;
    try {
      input = JSON.parse(body);
    } catch (error) {
      if (error instanceof SyntaxError) {
        return Response.json(
          { error: "invalid-json" },
          { status: 400, headers: editorHeaders },
        );
      }
      throw error;
    }
    const result = await importReviewed(deps, request, input);
    return Response.json({ ok: true, ...result }, { headers: editorHeaders });
  } catch (error) {
    if (error instanceof RangeError) {
      return Response.json(
        { error: error.message },
        { status: 422, headers: editorHeaders },
      );
    }
    if (error instanceof PersistenceError && error.code === "conflict") {
      return Response.json(
        { error: "conflict" },
        { status: 409, headers: editorHeaders },
      );
    }
    return respondToEditorError(error);
  }
}
