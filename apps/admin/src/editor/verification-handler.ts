import type { SessionVerifier } from "../authentication/session";
import { requireRequestPermission } from "../authorization/request";
import type { AccessRepository } from "../persistence/access-repository";
import { editorHeaders, respondToEditorError } from "./editor-response";
import { recordVerification } from "./verification-service";

type Dependencies = Parameters<typeof recordVerification>[0];

export async function handleVerification(
  deps: Dependencies,
  request: Request,
): Promise<Response> {
  try {
    let input: unknown;
    try {
      input = await request.json();
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      input = null;
    }

    const result = await recordVerification(deps, request, input);
    return Response.json(result, {
      status: result.ok ? 200 : result.error === "invalid" ? 400 : 409,
      headers: editorHeaders,
    });
  } catch (error) {
    return respondToEditorError(error);
  }
}

export async function handleVerificationHistory(
  deps: {
    readonly access: Pick<AccessRepository, "get">;
    readonly verifier: SessionVerifier<Request>;
    readonly list: () => Promise<readonly unknown[]>;
  },
  request: Request,
): Promise<Response> {
  try {
    await requireRequestPermission(
      deps.access,
      deps.verifier,
      request,
      "private:read",
    );
    const events = await deps.list();
    return Response.json({ events }, { headers: editorHeaders });
  } catch (error) {
    return respondToEditorError(error);
  }
}
