import type { SessionVerifier } from "../authentication/session";
import { requireRequestPermission } from "../authorization/request";
import type { ShopLocation } from "../domain/location";
import type { Shop } from "../domain/shop";
import type { AccessRepository } from "../persistence/access-repository";
import { prepareReviewedImport } from "./reviewed-import";

export interface ReviewedImportDependencies {
  readonly access: Pick<AccessRepository, "get">;
  readonly verifier: SessionVerifier<Request>;
  readonly geography: Readonly<Record<string, readonly string[]>>;
  readonly newId: () => string;
  readonly commit: (
    shops: readonly Shop[],
    locations: readonly ShopLocation[],
  ) => Promise<void>;
}

export async function importReviewed(
  deps: ReviewedImportDependencies,
  request: Request,
  input: unknown,
): Promise<{ readonly shops: number; readonly locations: number }> {
  await requireRequestPermission(
    deps.access,
    deps.verifier,
    request,
    "shop:edit",
  );
  const prepared = prepareReviewedImport(input, deps.geography);
  const shops: Shop[] = [];
  const locations: ShopLocation[] = [];
  const ids = new Set<string>();
  const newId = (): string => {
    const id = deps.newId();
    if (id.trim() === "" || ids.has(id)) {
      throw new RangeError("Import identifiers are invalid.");
    }
    ids.add(id);
    return id;
  };
  for (const group of prepared) {
    const shopId = newId();
    shops.push({ id: shopId, draft: group.shop, published: null });
    for (const draft of group.locations) {
      locations.push({ id: newId(), shopId, draft, published: null });
    }
  }
  await deps.commit(shops, locations);
  return { shops: shops.length, locations: locations.length };
}
