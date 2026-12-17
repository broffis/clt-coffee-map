import { createHash } from "node:crypto";
import {
  type LocationFormat,
  publishLocationDetails,
  type ShopLocation,
  validateLocationFormat,
} from "../domain/location";
import { type Shop, type ShopType, validateShopType } from "../domain/shop";

type Kind = "shop" | "location";

export interface ClassificationReview {
  readonly kind: Kind;
  readonly id: string;
  readonly fingerprint: string;
}

export interface ClassificationIssue {
  readonly kind: Kind;
  readonly id: string;
  readonly reason: "unreviewed" | "stale" | "invalid" | "missing-shop";
}

export class StaleClassificationError extends Error {}

export function classificationFingerprint(record: Shop | ShopLocation): string {
  return createHash("sha256").update(JSON.stringify(record)).digest("hex");
}

export function prepareShopConfirmation(
  shop: Shop,
  value: unknown,
  expectedFingerprint: string,
): { readonly shop: Shop; readonly review: ClassificationReview } {
  if (classificationFingerprint(shop) !== expectedFingerprint) {
    throw new StaleClassificationError();
  }
  validateShopType(value);
  const updated = { ...shop, draft: { ...shop.draft, type: value } };
  return {
    shop: updated,
    review: {
      kind: "shop",
      id: updated.id,
      fingerprint: classificationFingerprint(updated),
    },
  };
}

export function prepareLocationConfirmation(
  location: ShopLocation,
  value: unknown,
  expectedFingerprint: string,
): { readonly location: ShopLocation; readonly review: ClassificationReview } {
  if (classificationFingerprint(location) !== expectedFingerprint) {
    throw new StaleClassificationError();
  }
  validateLocationFormat(value);
  const updated = { ...location, draft: { ...location.draft, format: value } };
  return {
    location: updated,
    review: {
      kind: "location",
      id: updated.id,
      fingerprint: classificationFingerprint(updated),
    },
  };
}

export function suggestShopType(
  locations: readonly ShopLocation[],
): ShopType | null {
  const suggestions = new Set<ShopType>();
  for (const location of locations) {
    switch (location.draft.type) {
      case "coffee roaster":
        suggestions.add("roaster");
        break;
      case "cafe":
      case "bakery":
        suggestions.add(location.draft.type);
        break;
    }
  }
  return suggestions.size === 1
    ? (suggestions.values().next().value ?? null)
    : null;
}

export function suggestLocationFormat(
  location: ShopLocation,
): LocationFormat | null {
  return location.draft.type === "mobile coffee" ? "mobile" : null;
}

export function planClassificationCutover(
  shops: readonly Shop[],
  locations: readonly ShopLocation[],
  reviews: readonly ClassificationReview[],
): {
  readonly issues: readonly ClassificationIssue[];
  readonly shops: readonly Shop[];
  readonly locations: readonly ShopLocation[];
} {
  const issues: ClassificationIssue[] = [];

  function check(
    kind: Kind,
    record: Shop | ShopLocation,
    value: unknown,
  ): void {
    const matches = reviews.filter(
      (review) => review.kind === kind && review.id === record.id,
    );
    if (matches.length === 0) {
      issues.push({ kind, id: record.id, reason: "unreviewed" });
      return;
    }
    if (
      matches.length !== 1 ||
      matches[0].fingerprint !== classificationFingerprint(record)
    ) {
      issues.push({ kind, id: record.id, reason: "stale" });
      return;
    }
    try {
      if (kind === "shop") validateShopType(value);
      else validateLocationFormat(value);
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      issues.push({ kind, id: record.id, reason: "invalid" });
    }
  }

  const shopIds = new Set(shops.map((shop) => shop.id));
  for (const shop of shops) check("shop", shop, shop.draft.type);
  for (const location of locations) {
    if (!shopIds.has(location.shopId)) {
      issues.push({
        kind: "location",
        id: location.id,
        reason: "missing-shop",
      });
      continue;
    }
    check("location", location, location.draft.format);
    if (
      location.published !== null &&
      !issues.some(
        (issue) => issue.kind === "location" && issue.id === location.id,
      )
    ) {
      try {
        publishLocationDetails({
          ...location,
          draft: { ...location.published, format: location.draft.format },
        });
      } catch (error) {
        if (!(error instanceof RangeError)) throw error;
        issues.push({ kind: "location", id: location.id, reason: "invalid" });
      }
    }
  }

  if (issues.length > 0) return { issues, shops: [], locations: [] };
  return {
    issues,
    shops: shops.map((shop) => ({
      ...shop,
      published:
        shop.published === null
          ? null
          : { ...shop.published, type: shop.draft.type },
    })),
    locations: locations.map((location) => ({
      ...location,
      published:
        location.published === null
          ? null
          : { ...location.published, format: location.draft.format },
    })),
  };
}
