import { INVALID_PUBLISHED_SHOP_TYPE } from "./classification-messages";
import { validateIdentifier } from "./identifiers";
import {
  publishLocationDetails,
  type ShopLocation,
  validateLocationFormat,
} from "./location";
import { publishShopDetails, type Shop, validateShopType } from "./shop";

export function publishShopLocation(
  shop: Shop,
  location: ShopLocation,
): { shop: Shop; location: ShopLocation } {
  validateIdentifier(shop.id, "Shop ID");
  if (location.shopId !== shop.id) {
    throw new Error("Location does not belong to the shop.");
  }
  try {
    validateShopType(
      shop.published === null ? shop.draft.type : shop.published.type,
    );
  } catch (error) {
    if (!(error instanceof RangeError) || shop.published === null) throw error;
    throw new RangeError(INVALID_PUBLISHED_SHOP_TYPE);
  }
  validateLocationFormat(location.draft.format);

  return {
    shop: shop.published === null ? publishShopDetails(shop) : shop,
    location: publishLocationDetails(location),
  };
}

export function republishShopDetails(shop: Shop): Shop {
  if (shop.published === null) {
    throw new RangeError(
      "Publish a location before republishing shop details.",
    );
  }
  validateShopType(shop.draft.type);
  return publishShopDetails(shop);
}

export function unpublishLocation(location: ShopLocation): ShopLocation {
  return { ...location, published: null };
}

export function isShopVisible(
  shop: Shop,
  locations: readonly ShopLocation[],
): boolean {
  return (
    shop.published !== null &&
    locations.some(
      (location) => location.shopId === shop.id && location.published !== null,
    )
  );
}
