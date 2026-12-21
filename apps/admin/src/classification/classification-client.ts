import type { LocationDetails } from "../domain/location";
import type { ClassificationIssue } from "./review";

export type ClassificationRecord = {
  readonly id: string;
  readonly fingerprint: string;
};

export type ShopClassificationRecord = ClassificationRecord & {
  readonly draft: {
    readonly name: string;
    readonly type?: "roaster" | "cafe" | "bakery";
  };
  readonly suggestedType: "roaster" | "cafe" | "bakery" | null;
};

export type LocationClassificationRecord = ClassificationRecord & {
  readonly shopId: string;
  readonly draft: {
    readonly address?: LocationDetails["address"];
    readonly format?: "brick-and-mortar" | "mobile";
  };
  readonly suggestedFormat: "brick-and-mortar" | "mobile" | null;
};

export type ClassificationReviewData = {
  readonly shops: readonly ShopClassificationRecord[];
  readonly locations: readonly LocationClassificationRecord[];
  readonly reviews: readonly (ClassificationRecord & {
    readonly kind: "shop" | "location";
  })[];
};

export type ClassificationOutcome =
  | { readonly ok: true }
  | { readonly ok: false; readonly message: string };

export type CutoverOutcome =
  | {
      readonly ok: true;
      readonly shopCount: number;
      readonly locationCount: number;
      readonly issues: readonly ClassificationIssue[];
      readonly token: string;
      readonly publicUpdatePending?: boolean;
    }
  | {
      readonly ok: false;
      readonly message: string;
      readonly issues?: readonly ClassificationIssue[];
      readonly regenerationPending?: boolean;
    };

function isClassificationIssue(value: unknown): value is ClassificationIssue {
  return (
    typeof value === "object" &&
    value !== null &&
    "kind" in value &&
    (value.kind === "shop" || value.kind === "location") &&
    "id" in value &&
    typeof value.id === "string" &&
    "reason" in value &&
    (value.reason === "unreviewed" ||
      value.reason === "stale" ||
      value.reason === "invalid" ||
      value.reason === "missing-shop")
  );
}

export type ClassificationLoad = () => Promise<ClassificationReviewData>;
export type ClassificationConfirm = (
  kind: "shop" | "location",
  id: string,
  value: "roaster" | "cafe" | "bakery" | "brick-and-mortar" | "mobile",
  fingerprint: string,
) => Promise<ClassificationOutcome>;
export type ClassificationCutover = (
  phase: "preview" | "apply",
  token?: string,
  regenerationMode?: "manual" | "webhook",
) => Promise<CutoverOutcome>;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isRecord(value: unknown): value is ClassificationRecord {
  return (
    isObject(value) &&
    typeof value.id === "string" &&
    value.id.length > 0 &&
    typeof value.fingerprint === "string" &&
    /^[a-f0-9]{64}$/.test(value.fingerprint)
  );
}

function isShopType(value: unknown): value is "roaster" | "cafe" | "bakery" {
  return value === "roaster" || value === "cafe" || value === "bakery";
}

function isLocationFormat(
  value: unknown,
): value is "brick-and-mortar" | "mobile" {
  return value === "brick-and-mortar" || value === "mobile";
}

function isShopRecord(value: unknown): value is ShopClassificationRecord {
  return (
    isRecord(value) &&
    "draft" in value &&
    isObject(value.draft) &&
    typeof value.draft.name === "string" &&
    (value.draft.type === undefined || isShopType(value.draft.type)) &&
    "suggestedType" in value &&
    (value.suggestedType === null || isShopType(value.suggestedType))
  );
}

function isLocationRecord(
  value: unknown,
): value is LocationClassificationRecord {
  if (
    !isRecord(value) ||
    !("shopId" in value) ||
    typeof value.shopId !== "string" ||
    !("draft" in value) ||
    !isObject(value.draft) ||
    (value.draft.format !== undefined &&
      !isLocationFormat(value.draft.format)) ||
    !("suggestedFormat" in value) ||
    (value.suggestedFormat !== null && !isLocationFormat(value.suggestedFormat))
  ) {
    return false;
  }
  const address = value.draft.address;
  return (
    address === undefined ||
    address === null ||
    (isObject(address) &&
      [address.streetLine1, address.streetLine2, address.postalCode].every(
        (part) => part === null || typeof part === "string",
      ))
  );
}

function isReviewRecord(
  value: unknown,
): value is ClassificationReviewData["reviews"][number] {
  return (
    isRecord(value) &&
    "kind" in value &&
    (value.kind === "shop" || value.kind === "location")
  );
}

export async function loadClassificationReview(): Promise<ClassificationReviewData> {
  const response = await fetch("/api/admin/classification", {
    cache: "no-store",
    credentials: "same-origin",
  });
  if (response.status === 401)
    throw new Error(
      "Your session could not be verified. Sign in again and reload.",
    );
  if (response.status === 503)
    throw new Error(
      "Classification review is unavailable. Check the service and try again.",
    );
  if (!response.ok)
    throw new Error("Classification review could not be loaded.");
  const body: unknown = await response.json();
  if (
    typeof body !== "object" ||
    body === null ||
    !("shops" in body) ||
    !Array.isArray(body.shops) ||
    !("locations" in body) ||
    !Array.isArray(body.locations) ||
    !("reviews" in body) ||
    !Array.isArray(body.reviews) ||
    !body.shops.every(isShopRecord) ||
    !body.locations.every(isLocationRecord) ||
    !body.reviews.every(isReviewRecord)
  )
    throw new Error("Classification review returned invalid data.");
  return {
    shops: body.shops,
    locations: body.locations,
    reviews: body.reviews,
  };
}

export async function confirmClassification(
  kind: "shop" | "location",
  id: string,
  value: "roaster" | "cafe" | "bakery" | "brick-and-mortar" | "mobile",
  fingerprint: string,
): Promise<ClassificationOutcome> {
  try {
    const response = await fetch("/api/admin/classification", {
      method: "POST",
      cache: "no-store",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "confirm", kind, id, value, fingerprint }),
    });
    if (response.status === 409)
      return { ok: false, message: "Records changed. Reload the review." };
    if (response.ok) {
      const body: unknown = await response.json();
      if (isObject(body) && body.ok === true) return { ok: true };
      return {
        ok: false,
        message:
          "Confirmation outcome is uncertain. Load review to check the saved status before retrying.",
      };
    }
    if (response.status < 500)
      return { ok: false, message: "The classification could not be saved." };
    return {
      ok: false,
      message:
        "Confirmation outcome is uncertain. Load review to check the saved status before retrying.",
    };
  } catch {
    return {
      ok: false,
      message:
        "Confirmation outcome is uncertain. Load review to check the saved status before retrying.",
    };
  }
}

export async function requestClassificationCutover(
  phase: "preview" | "apply",
  token?: string,
  regenerationMode?: "manual" | "webhook",
): Promise<CutoverOutcome> {
  try {
    const response = await fetch("/api/admin/classification-cutover", {
      method: "POST",
      cache: "no-store",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phase,
        ...(token === undefined ? {} : { token }),
        ...(phase === "apply" && regenerationMode !== undefined
          ? { regenerationMode }
          : {}),
      }),
    });
    const body: unknown = await response.json();
    if (
      phase === "apply" &&
      response.status === 503 &&
      typeof body === "object" &&
      body !== null &&
      "error" in body &&
      body.error === "public-update-pending" &&
      "committed" in body &&
      body.committed === true
    ) {
      return {
        ok: false,
        message:
          "Classification changes were saved, but public regeneration failed. Retry regeneration without applying cutover again.",
        regenerationPending: true,
      };
    }
    if (
      response.status === 422 &&
      typeof body === "object" &&
      body !== null &&
      "error" in body &&
      body.error === "classification-review-incomplete" &&
      "issues" in body &&
      Array.isArray(body.issues) &&
      body.issues.length > 0 &&
      body.issues.every(isClassificationIssue)
    ) {
      return {
        ok: false,
        message:
          "Cutover is blocked. Resolve the review issues below, then preview again.",
        issues: body.issues,
      };
    }
    if (!response.ok)
      return {
        ok: false,
        message:
          response.status === 409
            ? "Records changed since preview. Preview again."
            : phase === "apply" && response.status >= 500
              ? "Cutover outcome is uncertain. Check saved classifications before retrying."
              : "The classification cutover could not be previewed or applied.",
      };
    if (
      typeof body !== "object" ||
      body === null ||
      !("shopCount" in body) ||
      typeof body.shopCount !== "number" ||
      !Number.isSafeInteger(body.shopCount) ||
      body.shopCount < 0 ||
      !("locationCount" in body) ||
      typeof body.locationCount !== "number" ||
      !Number.isSafeInteger(body.locationCount) ||
      body.locationCount < 0 ||
      !("issues" in body) ||
      !Array.isArray(body.issues) ||
      body.issues.length !== 0 ||
      !("token" in body) ||
      typeof body.token !== "string" ||
      !/^[a-f0-9]{64}$/.test(body.token) ||
      (phase === "apply" &&
        (!("committed" in body) || body.committed !== true)) ||
      (phase === "apply" &&
        regenerationMode === "manual" &&
        (!("publicUpdatePending" in body) || body.publicUpdatePending !== true))
    )
      return {
        ok: false,
        message:
          phase === "apply"
            ? "Cutover outcome is uncertain. Check saved classifications before retrying."
            : "The cutover returned invalid data.",
      };
    return {
      ok: true,
      shopCount: body.shopCount,
      locationCount: body.locationCount,
      issues: [],
      token: body.token,
      ...("publicUpdatePending" in body && body.publicUpdatePending === true
        ? { publicUpdatePending: true }
        : {}),
    };
  } catch {
    return {
      ok: false,
      message:
        phase === "apply"
          ? "Cutover outcome is uncertain. Check saved classifications before retrying."
          : "The classification cutover could not be previewed.",
    };
  }
}

export async function retryClassificationRegeneration(): Promise<ClassificationOutcome> {
  try {
    const response = await fetch("/api/admin/classification-cutover", {
      method: "POST",
      cache: "no-store",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phase: "regenerate" }),
    });
    const body: unknown = await response.json();
    if (
      response.ok &&
      typeof body === "object" &&
      body !== null &&
      "ok" in body &&
      body.ok === true
    )
      return { ok: true };
    return {
      ok: false,
      message:
        "Public regeneration could not be requested. The saved classification changes have not been reapplied.",
    };
  } catch {
    return {
      ok: false,
      message:
        "Public regeneration could not be requested. The saved classification changes have not been reapplied.",
    };
  }
}
