import type { SessionVerifier } from "../authentication/session";
import { requireRequestPermission } from "../authorization/request";
import {
  type LocationFormat,
  type ShopLocation,
  validateLocationFormat,
} from "../domain/location";
import { type Shop, type ShopType, validateShopType } from "../domain/shop";
import { editorHeaders, respondToEditorError } from "../editor/editor-response";
import type { AccessRepository } from "../persistence/access-repository";
import {
  type ClassificationReview,
  classificationFingerprint,
  StaleClassificationError,
  suggestLocationFormat,
  suggestShopType,
} from "./review";

type Confirmation =
  | {
      readonly kind: "shop";
      readonly id: string;
      readonly value: ShopType;
      readonly fingerprint: string;
      readonly reviewerId: string;
    }
  | {
      readonly kind: "location";
      readonly id: string;
      readonly value: LocationFormat;
      readonly fingerprint: string;
      readonly reviewerId: string;
    };

export interface ClassificationReviewStore {
  list(): Promise<{
    readonly shops: readonly Shop[];
    readonly locations: readonly ShopLocation[];
    readonly reviews: readonly ClassificationReview[];
  }>;
  confirm(input: Confirmation): Promise<void>;
}

export async function handleClassificationRequest(
  deps: {
    readonly access: Pick<AccessRepository, "get">;
    readonly verifier: SessionVerifier<Request>;
    readonly store: ClassificationReviewStore;
  },
  request: Request,
): Promise<Response> {
  try {
    const access = await requireRequestPermission(
      deps.access,
      deps.verifier,
      request,
      request.method === "GET" ? "private:read" : "shop:edit",
    );
    if (request.method === "GET") {
      const { shops, locations, reviews } = await deps.store.list();
      return Response.json(
        {
          shops: shops.map((shop) => ({
            ...shop,
            fingerprint: classificationFingerprint(shop),
            suggestedType: suggestShopType(
              locations.filter((location) => location.shopId === shop.id),
            ),
          })),
          locations: locations.map((location) => ({
            ...location,
            fingerprint: classificationFingerprint(location),
            suggestedFormat: suggestLocationFormat(location),
          })),
          reviews,
        },
        { headers: editorHeaders },
      );
    }
    if (request.method !== "POST") {
      return Response.json(
        { error: "method-not-allowed" },
        { status: 405, headers: editorHeaders },
      );
    }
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
      !("action" in input) ||
      input.action !== "confirm" ||
      !("kind" in input) ||
      (input.kind !== "shop" && input.kind !== "location") ||
      !("id" in input) ||
      typeof input.id !== "string" ||
      input.id.trim() === "" ||
      input.id !== input.id.trim() ||
      !("fingerprint" in input) ||
      typeof input.fingerprint !== "string" ||
      !/^[a-f0-9]{64}$/.test(input.fingerprint) ||
      !("value" in input)
    ) {
      return Response.json(
        { error: "invalid-request" },
        { status: 422, headers: editorHeaders },
      );
    }
    if (input.kind === "shop") {
      try {
        validateShopType(input.value);
      } catch (error) {
        if (!(error instanceof RangeError)) throw error;
        return Response.json(
          { error: "invalid-request" },
          { status: 422, headers: editorHeaders },
        );
      }
      await deps.store.confirm({
        kind: "shop",
        id: input.id,
        value: input.value,
        fingerprint: input.fingerprint,
        reviewerId: access.userId,
      });
    } else {
      try {
        validateLocationFormat(input.value);
      } catch (error) {
        if (!(error instanceof RangeError)) throw error;
        return Response.json(
          { error: "invalid-request" },
          { status: 422, headers: editorHeaders },
        );
      }
      await deps.store.confirm({
        kind: "location",
        id: input.id,
        value: input.value,
        fingerprint: input.fingerprint,
        reviewerId: access.userId,
      });
    }
    return Response.json({ ok: true }, { headers: editorHeaders });
  } catch (error) {
    if (error instanceof StaleClassificationError) {
      return Response.json(
        { error: "stale-review" },
        { status: 409, headers: editorHeaders },
      );
    }
    return respondToEditorError(error);
  }
}
