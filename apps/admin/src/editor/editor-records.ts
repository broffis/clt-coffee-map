import type { SessionVerifier } from "../authentication/session";
import { requireRequestPermission } from "../authorization/request";
import type { AccessRepository } from "../persistence/access-repository";
import type { Repositories } from "../persistence/repositories";
import { PersistenceError } from "../persistence/errors";
import { editorHeaders, respondToEditorError } from "./editor-response";

export interface EditorRecordsDependencies {
  readonly access: Pick<AccessRepository, "get">;
  readonly repositories: Pick<Repositories, "shops" | "locations">;
  readonly verifier: SessionVerifier<Request>;
  readonly geography: Readonly<Record<string, readonly string[]>>;
}

// Returns only draft fields in the form's own shape, for private admins.
export async function handleEditorRecords(
  deps: EditorRecordsDependencies,
  request: Request,
): Promise<Response> {
  try {
    await requireRequestPermission(
      deps.access,
      deps.verifier,
      request,
      "private:read",
    );
    let geography: Readonly<Record<string, readonly string[]>> | null;
    try {
      geography = deps.geography;
    } catch (error) {
      if (
        !(error instanceof PersistenceError) ||
        error.code !== "configuration"
      )
        throw error;
      geography = null;
    }
    const shops = await deps.repositories.shops.list();
    const records = await Promise.all(
      shops.map(async (shop) => ({
        id: shop.id,
        name: shop.draft.name,
        ...(shop.draft.type === undefined ? {} : { type: shop.draft.type }),
        website: shop.draft.links?.website ?? "",
        photos: shop.draft.photos ?? [],
        ...(shop.draft.logoPhotoId === undefined
          ? {}
          : { logoPhotoId: shop.draft.logoPhotoId }),
        published: shop.published !== null,
        locations: (await deps.repositories.locations.listByShop(shop.id)).map(
          ({ id, draft, published }) => ({
            id,
            published: published !== null,
            cityId: draft.cityId,
            regionId: draft.regionId,
            neighborhoodId: draft.neighborhoodId,
            type: draft.type,
            ...(draft.format === undefined ? {} : { format: draft.format }),
            ...(draft.mobileSpot === undefined
              ? {}
              : { mobileSpot: draft.mobileSpot }),
            streetLine1: draft.address?.streetLine1 ?? "",
            streetLine2: draft.address?.streetLine2 ?? "",
            postalCode: draft.address?.postalCode ?? "",
            latitude: draft.coordinates?.latitude.toString() ?? "",
            longitude: draft.coordinates?.longitude.toString() ?? "",
            website: draft.links?.website ?? "",
            hoursInfoUrl: draft.hoursInfoUrl ?? "",
            regularHours: draft.regularHours,
          }),
        ),
      })),
    );
    return Response.json(
      { shops: records, geography },
      { headers: editorHeaders },
    );
  } catch (error) {
    return respondToEditorError(error);
  }
}
