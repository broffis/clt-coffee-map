import type { ImportOutcome } from "./ReviewedImport";

export async function uploadReviewedImport(
  file: Pick<File, "size" | "text">,
): Promise<ImportOutcome> {
  if (file.size > 1_000_000) {
    return { ok: false, message: "The import file is too large." };
  }
  try {
    const response = await fetch("/api/admin/import", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: await file.text(),
    });
    if (response.status === 409) {
      return {
        ok: false,
        message:
          "The database is not empty or an import was already completed.",
      };
    }
    if (response.status >= 500) {
      return {
        ok: false,
        message:
          "Import status is unknown. Check the database before retrying.",
      };
    }
    if (!response.ok) {
      return {
        ok: false,
        message: "Import failed. Check the preview and server configuration.",
      };
    }
    const value: unknown = await response.json();
    if (
      typeof value !== "object" ||
      value === null ||
      !("ok" in value) ||
      value.ok !== true ||
      !("shops" in value) ||
      !Number.isSafeInteger(value.shops) ||
      !("locations" in value) ||
      !Number.isSafeInteger(value.locations) ||
      typeof value.shops !== "number" ||
      value.shops < 1 ||
      typeof value.locations !== "number" ||
      value.locations < 1
    ) {
      return {
        ok: false,
        message:
          "Import response was invalid. Check the database before retrying.",
      };
    }
    return { ok: true, shops: value.shops, locations: value.locations };
  } catch {
    return {
      ok: false,
      message: "Import status is unknown. Check the database before retrying.",
    };
  }
}
