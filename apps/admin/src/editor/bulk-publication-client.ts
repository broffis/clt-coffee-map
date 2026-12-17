export type BulkAction = "publish" | "unpublish";
export type BulkPreview = {
  readonly shopCount: number;
  readonly locationCount: number;
  readonly shops: readonly { readonly id: string; readonly name: string }[];
  readonly locations: readonly {
    readonly id: string;
    readonly shopId: string;
  }[];
  readonly issues: readonly string[];
  readonly token: string;
};
export type BulkOutcome =
  | ({ readonly ok: true } & BulkPreview)
  | {
      readonly ok: false;
      readonly message: string;
      readonly issues?: readonly string[];
    };
export type BulkRequest = (
  action: BulkAction,
  phase: "preview" | "apply",
  token?: string,
) => Promise<BulkOutcome>;

function isPreview(value: unknown): value is BulkPreview {
  if (typeof value !== "object" || value === null) return false;
  const data: Record<string, unknown> = Object.fromEntries(
    Object.entries(value),
  );
  return (
    typeof data.shopCount === "number" &&
    Number.isSafeInteger(data.shopCount) &&
    data.shopCount >= 0 &&
    typeof data.locationCount === "number" &&
    Number.isSafeInteger(data.locationCount) &&
    data.locationCount >= 0 &&
    typeof data.token === "string" &&
    /^[a-f0-9]{64}$/.test(data.token) &&
    Array.isArray(data.shops) &&
    data.shops.every(
      (shop: unknown) =>
        typeof shop === "object" &&
        shop !== null &&
        "id" in shop &&
        typeof shop.id === "string" &&
        "name" in shop &&
        typeof shop.name === "string",
    ) &&
    Array.isArray(data.locations) &&
    data.locations.every(
      (location: unknown) =>
        typeof location === "object" &&
        location !== null &&
        "id" in location &&
        typeof location.id === "string" &&
        "shopId" in location &&
        typeof location.shopId === "string",
    ) &&
    Array.isArray(data.issues) &&
    data.issues.every((issue: unknown) => typeof issue === "string") &&
    data.shopCount === data.shops.length &&
    data.locationCount === data.locations.length
  );
}

export async function requestBulkPublication(
  action: BulkAction,
  phase: "preview" | "apply",
  token?: string,
): Promise<BulkOutcome> {
  let response: Response;
  try {
    response = await fetch("/api/admin/bulk-publication", {
      method: "POST",
      cache: "no-store",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action,
        phase,
        ...(token === undefined ? {} : { token }),
      }),
    });
  } catch {
    return {
      ok: false,
      message:
        phase === "apply"
          ? "The bulk outcome is uncertain. Check publication and delivery status before retrying."
          : "Bulk preview could not be loaded.",
    };
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return {
      ok: false,
      message:
        phase === "apply"
          ? "The bulk outcome is uncertain. Check publication and delivery status before retrying."
          : "Bulk preview could not be loaded.",
    };
  }
  const code =
    typeof body === "object" && body !== null && "error" in body
      ? body.error
      : undefined;
  if (code === "invalid-drafts" && isPreview(body)) {
    return {
      ok: false,
      message: "Invalid drafts; nothing was changed.",
      issues: body.issues,
    };
  }
  if (code === "stale-preview")
    return {
      ok: false,
      message:
        "Records changed since the preview. Nothing was changed; preview again.",
    };
  if (code === "photo-delivery-pending") {
    const pending =
      typeof body === "object" &&
      body !== null &&
      "deliveryPending" in body &&
      Array.isArray(body.deliveryPending) &&
      body.deliveryPending.every((id: unknown) => typeof id === "string")
        ? body.deliveryPending.map(
            (id: string) => `Photo delivery pending for shop ${id}.`,
          )
        : undefined;
    return {
      ok: false,
      message:
        "Database changes were saved, but photo delivery failed and public regeneration was not triggered. Check the pending shops; individual delivery retries also trigger regeneration.",
      issues: pending,
    };
  }
  if (code === "public-update-pending")
    return {
      ok: false,
      message:
        "Database changes were saved, but public regeneration failed. The public site may be stale.",
    };
  if (response.status === 401)
    return {
      ok: false,
      message: "Your session could not be verified. Sign in again.",
    };
  if (response.status === 403)
    return { ok: false, message: "This account is not authorized to publish." };
  if (!response.ok || !isPreview(body))
    return {
      ok: false,
      message:
        phase === "apply"
          ? "The bulk outcome is uncertain. Check publication and delivery status before retrying."
          : "Bulk preview could not be loaded.",
    };
  return { ok: true, ...body };
}
