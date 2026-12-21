import type { SessionVerifier } from "../authentication/session";
import { requireRequestPermission } from "../authorization/request";
import { editorHeaders, respondToEditorError } from "../editor/editor-response";
import type { AccessRepository } from "../persistence/access-repository";
import type { PublicRegenerationTrigger } from "../publication/public-regeneration";
import type { ClassificationCutoverStore } from "./cutover";
import { StaleClassificationPreviewError } from "./cutover";

export async function handleClassificationCutover(
  deps: {
    readonly access: Pick<AccessRepository, "get">;
    readonly verifier: SessionVerifier<Request>;
    readonly store: ClassificationCutoverStore;
    readonly regeneration: PublicRegenerationTrigger;
  },
  request: Request,
): Promise<Response> {
  try {
    await requireRequestPermission(
      deps.access,
      deps.verifier,
      request,
      "shop:publish",
    );
    let input: unknown;
    try {
      input = await request.json();
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      return Response.json(
        { error: "invalid-request" },
        { status: 400, headers: editorHeaders },
      );
    }
    if (
      typeof input !== "object" ||
      input === null ||
      !("phase" in input) ||
      (input.phase !== "preview" &&
        input.phase !== "apply" &&
        input.phase !== "regenerate") ||
      (input.phase === "apply" &&
        (!("token" in input) ||
          typeof input.token !== "string" ||
          !/^[a-f0-9]{64}$/.test(input.token))) ||
      ("regenerationMode" in input &&
        input.regenerationMode !== "manual" &&
        input.regenerationMode !== "webhook")
    ) {
      return Response.json(
        { error: "invalid-request" },
        { status: 422, headers: editorHeaders },
      );
    }
    if (input.phase === "regenerate") {
      try {
        await deps.regeneration.trigger({ action: "classification-cutover" });
      } catch {
        return Response.json(
          { error: "public-update-pending" },
          { status: 503, headers: editorHeaders },
        );
      }
      return Response.json({ ok: true }, { headers: editorHeaders });
    }
    const plan =
      input.phase === "preview"
        ? await deps.store.preview()
        : await deps.store.apply(
            "token" in input && typeof input.token === "string"
              ? input.token
              : "",
          );
    const details = {
      shopCount: plan.shops.filter((shop) => shop.published !== null).length,
      locationCount: plan.locations.filter(
        (location) => location.published !== null,
      ).length,
      issues: plan.issues,
      token: plan.token,
    };
    if (plan.issues.length > 0) {
      return Response.json(
        { ...details, error: "classification-review-incomplete" },
        { status: 422, headers: editorHeaders },
      );
    }
    if (input.phase === "apply") {
      if ("regenerationMode" in input && input.regenerationMode === "manual") {
        return Response.json(
          { ...details, committed: true, publicUpdatePending: true },
          { headers: editorHeaders },
        );
      }
      try {
        await deps.regeneration.trigger({ action: "classification-cutover" });
      } catch {
        return Response.json(
          { ...details, error: "public-update-pending", committed: true },
          { status: 503, headers: editorHeaders },
        );
      }
      return Response.json(
        { ...details, committed: true },
        { headers: editorHeaders },
      );
    }
    return Response.json(details, { headers: editorHeaders });
  } catch (error) {
    if (error instanceof StaleClassificationPreviewError) {
      return Response.json(
        { error: "stale-preview" },
        { status: 409, headers: editorHeaders },
      );
    }
    return respondToEditorError(error);
  }
}
