import { PersistenceError } from "../persistence/errors";

export function readImportGeography(
  env: Readonly<Record<string, string | undefined>>,
): Readonly<Record<string, readonly string[]>> {
  const invalid = () =>
    new PersistenceError(
      "configuration",
      "Import geography configuration is invalid.",
    );
  let value: unknown;
  try {
    value = JSON.parse(env.IMPORT_ALLOWED_GEOGRAPHY ?? "");
  } catch (error) {
    if (error instanceof SyntaxError) throw invalid();
    throw error;
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw invalid();
  }
  const entries = Object.entries(value);
  if (entries.length === 0) throw invalid();
  for (const [region, cities] of entries) {
    if (
      region.trim() !== region ||
      region === "" ||
      !Array.isArray(cities) ||
      cities.length === 0 ||
      cities.some(
        (city) =>
          typeof city !== "string" || city === "" || city.trim() !== city,
      ) ||
      new Set(cities).size !== cities.length
    ) {
      throw invalid();
    }
  }
  return Object.fromEntries(entries);
}
