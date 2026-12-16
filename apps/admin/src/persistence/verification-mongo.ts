import type { Document, Filter } from "mongodb";
import type { VerificationRepository } from "../editor/verification-service";

type Matches = (
  collection: "shops" | "locations",
  filter: Filter<Document & { _id: string }>,
) => Promise<boolean>;

type Save = (event: Document & { _id: string }) => Promise<void>;

export function createVerificationRepository(
  matches: Matches,
  save: Save,
  newId: () => string,
): VerificationRepository {
  return {
    async confirmShopOpen(id, name, review) {
      if (!(await matches("shops", { _id: id, "draft.name": name })))
        return false;
      await save({
        _id: newId(),
        kind: "shop-open",
        shopId: id,
        name,
        basis: "personal knowledge",
        ...review,
      });
      return true;
    },
    async confirmLocation(id, shopId, cityId, address, coordinates, review) {
      if (
        !(await matches("locations", {
          _id: id,
          shopId,
          "draft.cityId": cityId,
          "draft.address.streetLine1": address.streetLine1,
          "draft.address.streetLine2": address.streetLine2,
          "draft.address.postalCode": address.postalCode,
          "draft.coordinates.latitude": coordinates.latitude,
          "draft.coordinates.longitude": coordinates.longitude,
        }))
      )
        return false;
      await save({
        _id: newId(),
        kind: "location",
        locationId: id,
        shopId,
        cityId,
        address,
        coordinates,
        basis: "personal knowledge",
        ...review,
      });
      return true;
    },
  };
}
