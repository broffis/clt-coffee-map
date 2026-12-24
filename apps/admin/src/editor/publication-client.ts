import {
  INVALID_LOCATION_FORMAT,
  INVALID_PUBLISHED_SHOP_TYPE,
  INVALID_SHOP_TYPE,
} from "../domain/classification-messages";

export type PublicationAction =
  | "publish-location"
  | "unpublish-location"
  | "republish-shop"
  | "retry-photo-delivery";

export type PublicationOutcome =
  | { readonly ok: true }
  | { readonly ok: false; readonly message: string; readonly saved?: true };

async function unavailableOutcome(
  response: Response,
): Promise<PublicationOutcome> {
  try {
    const body: unknown = await response.json();
    if (
      typeof body === "object" &&
      body !== null &&
      "error" in body &&
      body.error === "photo-delivery-pending"
    ) {
      return {
        ok: false,
        saved: true,
        message:
          "The change was saved, but photos could not be delivered. Select Retry photo delivery.",
      };
    }
    if (
      typeof body === "object" &&
      body !== null &&
      "error" in body &&
      body.error === "public-update-pending"
    ) {
      return {
        ok: false,
        saved: true,
        message:
          "The change was saved, but the public update could not be triggered. The public site may not reflect this change.",
      };
    }
  } catch {
    // A non-JSON response does not establish whether the change was saved.
  }
  return {
    ok: false,
    message:
      "Publication or the public update could not be completed. Check the current status and try again later.",
  };
}

async function classificationError(response: Response): Promise<string | null> {
  try {
    const body: unknown = await response.json();
    if (
      typeof body === "object" &&
      body !== null &&
      "errors" in body &&
      typeof body.errors === "object" &&
      body.errors !== null &&
      "form" in body.errors &&
      (body.errors.form === INVALID_SHOP_TYPE ||
        body.errors.form === INVALID_LOCATION_FORMAT ||
        body.errors.form === INVALID_PUBLISHED_SHOP_TYPE)
    ) {
      return body.errors.form;
    }
  } catch {
    // Keep the generic message for malformed responses.
  }
  return null;
}

export async function updateLocationPublication(
  shopId: string,
  locationId: string | undefined,
  action: PublicationAction,
): Promise<PublicationOutcome> {
  let response: Response;
  try {
    response = await fetch("/api/admin/publication", {
      method: "POST",
      cache: "no-store",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        shopId,
        ...(locationId === undefined ? {} : { locationId }),
        action,
      }),
    });
  } catch {
    return {
      ok: false,
      message:
        "Publication could not be updated. Check your connection and try again.",
    };
  }
  switch (response.status) {
    case 200:
      return { ok: true };
    case 401:
      return {
        ok: false,
        message: "Your session could not be verified. Please sign in again.",
      };
    case 403:
      return {
        ok: false,
        message: "This account is not approved to publish shops.",
      };
    case 422: {
      const message = await classificationError(response);
      return {
        ok: false,
        message:
          message ??
          (action === "republish-shop"
            ? "The shop details could not be republished."
            : action === "retry-photo-delivery"
              ? "Photo delivery could not be retried."
              : "This location could not be published."),
      };
    }
    case 503:
      return unavailableOutcome(response);
    default:
      return {
        ok: false,
        message: "Publication could not be updated. Try again.",
      };
  }
}
