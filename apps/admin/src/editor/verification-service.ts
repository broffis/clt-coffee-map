import type { SessionVerifier } from "../authentication/session";
import { requireRequestPermission } from "../authorization/request";
import type { LocationDetails } from "../domain/location";
import type { AccessRepository } from "../persistence/access-repository";

export interface VerificationReview {
  readonly verifiedOn: string;
  readonly recordedAt: string;
  readonly reviewerId: string;
}

export interface VerificationRepository {
  confirmShopOpen(
    id: string,
    name: string,
    review: VerificationReview,
  ): Promise<boolean>;
  confirmLocation(
    id: string,
    shopId: string,
    cityId: string,
    address: NonNullable<LocationDetails["address"]>,
    coordinates: NonNullable<LocationDetails["coordinates"]>,
    review: VerificationReview,
  ): Promise<boolean>;
}

export async function recordVerification(
  deps: {
    readonly access: Pick<AccessRepository, "get">;
    readonly verifier: SessionVerifier<Request>;
    readonly repository: VerificationRepository;
    readonly now: () => Date;
  },
  request: Request,
  input: unknown,
): Promise<{ ok: true } | { ok: false; error: "invalid" | "changed" }> {
  const access = await requireRequestPermission(
    deps.access,
    deps.verifier,
    request,
    "shop:edit",
  );
  if (typeof input !== "object" || input === null) {
    return { ok: false, error: "invalid" };
  }
  const value = input as Record<string, unknown>;
  const recordedAt = deps.now().toISOString();
  if (
    typeof value.verifiedOn !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value.verifiedOn)
  ) {
    return { ok: false, error: "invalid" };
  }
  const date = new Date(`${value.verifiedOn}T00:00:00Z`);
  if (
    !Number.isFinite(date.valueOf()) ||
    date.toISOString().slice(0, 10) !== value.verifiedOn ||
    value.verifiedOn > recordedAt.slice(0, 10)
  ) {
    return { ok: false, error: "invalid" };
  }
  const review = {
    verifiedOn: value.verifiedOn,
    recordedAt,
    reviewerId: access.userId,
  };
  if (
    typeof value.id !== "string" ||
    value.id.trim() === "" ||
    value.id !== value.id.trim()
  ) {
    return { ok: false, error: "invalid" };
  }
  let saved: boolean;
  if (
    value.kind === "shop-open" &&
    typeof value.name === "string" &&
    value.name.trim() !== ""
  ) {
    saved = await deps.repository.confirmShopOpen(value.id, value.name, review);
  } else if (
    value.kind === "location" &&
    typeof value.shopId === "string" &&
    value.shopId.trim() !== "" &&
    typeof value.cityId === "string" &&
    value.cityId.trim() !== "" &&
    isAddress(value.address) &&
    isCoordinates(value.coordinates)
  ) {
    saved = await deps.repository.confirmLocation(
      value.id,
      value.shopId,
      value.cityId,
      value.address,
      value.coordinates,
      review,
    );
  } else {
    return { ok: false, error: "invalid" };
  }
  return saved ? { ok: true } : { ok: false, error: "changed" };
}

function isAddress(
  value: unknown,
): value is NonNullable<LocationDetails["address"]> {
  if (typeof value !== "object" || value === null) return false;
  const address = value as Record<string, unknown>;
  return (
    typeof address.streetLine1 === "string" &&
    address.streetLine1.trim() !== "" &&
    (address.streetLine2 === null || typeof address.streetLine2 === "string") &&
    (address.postalCode === null || typeof address.postalCode === "string")
  );
}

function isCoordinates(
  value: unknown,
): value is NonNullable<LocationDetails["coordinates"]> {
  if (typeof value !== "object" || value === null) return false;
  const coordinates = value as Record<string, unknown>;
  return (
    typeof coordinates.latitude === "number" &&
    Number.isFinite(coordinates.latitude) &&
    Math.abs(coordinates.latitude) <= 90 &&
    typeof coordinates.longitude === "number" &&
    Number.isFinite(coordinates.longitude) &&
    Math.abs(coordinates.longitude) <= 180
  );
}
