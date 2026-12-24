import type { SessionVerifier } from "../authentication/session";
import { requireRequestPermission } from "../authorization/request";
import {
  publishLocationDetails,
  type ShopLocation,
  validateLocationFormat,
} from "../domain/location";
import {
  publishShopDetails,
  type Shop,
  validateShopType,
} from "../domain/shop";
import { editorHeaders, respondToEditorError } from "../editor/editor-response";
import type { AccessRepository } from "../persistence/access-repository";
import type { PhotoDelivery } from "../photos/delivery";
import type { PublicRegenerationTrigger } from "./public-regeneration";

export type BulkAction = "publish" | "unpublish";
export type BulkPlan = {
  readonly shops: readonly Shop[];
  readonly locations: readonly ShopLocation[];
  readonly issues: readonly string[];
  readonly token: string;
};
export interface BulkPublicationStore {
  preview(action: BulkAction): Promise<BulkPlan>;
  apply(action: BulkAction, token: string): Promise<BulkPlan>;
}
export class StaleBulkPreviewError extends Error {}

export function planBulkPublication(
  action: BulkAction,
  shops: readonly Shop[],
  locations: readonly ShopLocation[],
): { shops: Shop[]; locations: ShopLocation[]; issues: string[] } {
  if (action === "unpublish") {
    return {
      shops: [],
      locations: locations
        .filter((location) => location.published !== null)
        .map((location) => ({ ...location, published: null })),
      issues: [],
    };
  }
  const result: { shops: Shop[]; locations: ShopLocation[]; issues: string[] } =
    { shops: [], locations: [], issues: [] };
  for (const shop of shops) {
    try {
      validateShopType(shop.draft.type);
      result.shops.push(publishShopDetails(shop));
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      result.issues.push(`Shop ${shop.id}: ${error.message}`);
    }
  }
  const shopIds = new Set(shops.map((shop) => shop.id));
  for (const location of locations) {
    if (!shopIds.has(location.shopId)) {
      result.issues.push(`Location ${location.id}: shop not found.`);
      continue;
    }
    try {
      validateLocationFormat(location.draft.format);
      result.locations.push(publishLocationDetails(location));
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      result.issues.push(`Location ${location.id}: ${error.message}`);
    }
  }
  return result;
}

export async function handleBulkPublication(
  deps: {
    readonly access: Pick<AccessRepository, "get">;
    readonly verifier: SessionVerifier<Request>;
    readonly store: BulkPublicationStore;
    readonly photoDelivery: PhotoDelivery;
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
      !("action" in input) ||
      (input.action !== "publish" && input.action !== "unpublish") ||
      !("phase" in input) ||
      (input.phase !== "preview" && input.phase !== "apply") ||
      (input.phase === "apply" &&
        (!("token" in input) ||
          typeof input.token !== "string" ||
          !/^[a-f0-9]{64}$/.test(input.token)))
    ) {
      return Response.json(
        { error: "invalid-request" },
        { status: 422, headers: editorHeaders },
      );
    }
    const action = input.action;
    const plan =
      input.phase === "preview"
        ? await deps.store.preview(action)
        : await deps.store.apply(
            action,
            "token" in input && typeof input.token === "string"
              ? input.token
              : "",
          );
    const details = {
      shopCount: plan.shops.length,
      locationCount: plan.locations.length,
      shops: plan.shops.map(({ id, draft }) => ({ id, name: draft.name })),
      locations: plan.locations.map(({ id, shopId }) => ({ id, shopId })),
      issues: plan.issues,
      token: plan.token,
    };
    if (plan.issues.length > 0) {
      return Response.json(
        { ...details, error: "invalid-drafts" },
        { status: 422, headers: editorHeaders },
      );
    }
    if (
      input.phase === "preview" ||
      (plan.shops.length === 0 && plan.locations.length === 0)
    ) {
      return Response.json(details, { headers: editorHeaders });
    }
    if (action === "publish") {
      const locationShopIds = new Set(
        plan.locations.map((location) => location.shopId),
      );
      const deliveryShops = plan.shops.filter(
        (shop) =>
          locationShopIds.has(shop.id) &&
          (shop.published?.photos?.length ?? 0) > 0,
      );
      for (let index = 0; index < deliveryShops.length; index += 1) {
        const shop = deliveryShops[index];
        try {
          for (const photo of shop.published?.photos ?? []) {
            for (const variant of photo.variants)
              await deps.photoDelivery.copy(variant.key);
          }
        } catch {
          return Response.json(
            {
              ...details,
              error: "photo-delivery-pending",
              deliveryPending: deliveryShops
                .slice(index)
                .map((pending) => pending.id),
            },
            { status: 503, headers: editorHeaders },
          );
        }
      }
    }
    try {
      await deps.regeneration.trigger({
        action: action === "publish" ? "bulk-publish" : "bulk-unpublish",
      });
    } catch {
      return Response.json(
        { ...details, error: "public-update-pending" },
        { status: 503, headers: editorHeaders },
      );
    }
    return Response.json(details, { headers: editorHeaders });
  } catch (error) {
    if (error instanceof StaleBulkPreviewError) {
      return Response.json(
        { error: "stale-preview" },
        { status: 409, headers: editorHeaders },
      );
    }
    return respondToEditorError(error);
  }
}
