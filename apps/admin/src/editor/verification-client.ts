import type { LocationDetails } from "../domain/location";

export type VerificationInput =
  | {
      readonly kind: "shop-open";
      readonly id: string;
      readonly name: string;
      readonly verifiedOn: string;
    }
  | {
      readonly kind: "location";
      readonly id: string;
      readonly shopId: string;
      readonly cityId: string;
      readonly verifiedOn: string;
      readonly address: NonNullable<LocationDetails["address"]>;
      readonly coordinates: NonNullable<LocationDetails["coordinates"]>;
    };

export type VerificationOutcome =
  | { readonly ok: true }
  | { readonly ok: false; readonly message: string };

interface VerificationEventBase {
  readonly _id: string;
  readonly shopId: string;
  readonly verifiedOn: string;
  readonly recordedAt: string;
}

export type VerificationEvent = VerificationEventBase &
  (
    | { readonly kind: "shop-open"; readonly name: string }
    | {
        readonly kind: "location";
        readonly locationId: string;
        readonly cityId: string;
        readonly address: NonNullable<LocationDetails["address"]>;
        readonly coordinates: NonNullable<LocationDetails["coordinates"]>;
      }
  );

export async function loadVerificationHistory(): Promise<
  | { readonly ok: true; readonly events: readonly VerificationEvent[] }
  | { readonly ok: false; readonly message: string }
> {
  try {
    const response = await fetch("/api/admin/verification", {
      cache: "no-store",
      credentials: "same-origin",
    });
    if (response.ok) {
      const body: unknown = await response.json();
      if (
        typeof body === "object" &&
        body !== null &&
        "events" in body &&
        Array.isArray(body.events) &&
        body.events.every(isEvent)
      ) {
        return { ok: true, events: body.events };
      }
    }
  } catch (error) {
    console.error("Could not load confirmation history", error);
  }
  return { ok: false, message: "Confirmation history could not be loaded." };
}

function isEvent(value: unknown): value is VerificationEvent {
  if (typeof value !== "object" || value === null) return false;
  const event = value as Record<string, unknown>;
  const common =
    typeof event._id === "string" &&
    typeof event.shopId === "string" &&
    typeof event.verifiedOn === "string" &&
    typeof event.recordedAt === "string";
  if (!common) return false;
  if (event.kind === "shop-open") return typeof event.name === "string";
  if (
    event.kind !== "location" ||
    typeof event.locationId !== "string" ||
    typeof event.cityId !== "string" ||
    typeof event.address !== "object" ||
    event.address === null ||
    typeof event.coordinates !== "object" ||
    event.coordinates === null
  )
    return false;
  const address = event.address as Record<string, unknown>;
  const coordinates = event.coordinates as Record<string, unknown>;
  return (
    typeof address.streetLine1 === "string" &&
    (address.streetLine2 === null || typeof address.streetLine2 === "string") &&
    (address.postalCode === null || typeof address.postalCode === "string") &&
    typeof coordinates.latitude === "number" &&
    Number.isFinite(coordinates.latitude) &&
    typeof coordinates.longitude === "number" &&
    Number.isFinite(coordinates.longitude)
  );
}

export async function sendVerification(
  input: VerificationInput,
): Promise<VerificationOutcome> {
  let response: Response;
  try {
    response = await fetch("/api/admin/verification", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
  } catch {
    return {
      ok: false,
      message:
        "The confirmation outcome is uncertain. Check confirmation history before retrying.",
    };
  }
  if (response.status === 200) {
    try {
      const body: unknown = await response.json();
      if (
        typeof body === "object" &&
        body !== null &&
        "ok" in body &&
        body.ok === true
      ) {
        return { ok: true };
      }
    } catch (error) {
      console.error("Could not read confirmation response", error);
    }
    return {
      ok: false,
      message:
        "The confirmation outcome is uncertain. Check confirmation history before retrying.",
    };
  }
  if (response.status === 409) {
    return { ok: false, message: "The record changed. Reload and review it." };
  }
  if (response.status === 401 || response.status === 403) {
    return { ok: false, message: "Your session cannot update this record." };
  }
  return {
    ok: false,
    message:
      "The confirmation outcome may be uncertain. Check confirmation history before retrying.",
  };
}
