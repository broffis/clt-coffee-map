import type { SessionVerifier } from "../authentication/session";
import { requireRequestPermission } from "../authorization/request";
import {
  type LocationDetails,
  type LocationFormat,
  type LocationType,
  type MobileSpot,
  validateLocationFormat,
} from "../domain/location";
import { validateVerifiedDate } from "../domain/validation";
import type { AccessRepository } from "../persistence/access-repository";
import type { Repositories } from "../persistence/repositories";
import type { RegionDefaults } from "./region-defaults";
import { parseRegularHours } from "./regular-hours-input";

const LOCATION_TYPES: readonly string[] = [
  "cafe",
  "bakery",
  "mobile coffee",
  "coffee roaster",
];

export interface LocationDraftDependencies {
  readonly access: Pick<AccessRepository, "get">;
  readonly repositories: Pick<Repositories, "shops" | "locations">;
  readonly verifier: SessionVerifier<Request>;
  readonly newId: () => string;
  readonly defaults: RegionDefaults;
  readonly geography: Readonly<Record<string, readonly string[]>>;
}

type ErrorField =
  | "form"
  | "shopId"
  | "type"
  | "format"
  | "mobileSpot"
  | "cityId"
  | "regularHours"
  | "hoursInfoUrl"
  | "streetLine1"
  | "streetLine2"
  | "postalCode"
  | "latitude"
  | "longitude"
  | "website";

export type LocationDraftErrors = Partial<Record<ErrorField, string>>;

export type LocationDraftResult =
  | { readonly ok: true; readonly id: string }
  | { readonly ok: false; readonly errors: LocationDraftErrors };

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function orNull(value: string): string | null {
  return value === "" ? null : value;
}

function parseCoordinate(value: string, limit: number): number | null {
  const number = value === "" ? Number.NaN : Number(value);
  return Number.isFinite(number) && Math.abs(number) <= limit ? number : null;
}

function updateMobileSpot(
  input: unknown,
  current: MobileSpot | null | undefined,
  format: LocationFormat | undefined,
  coordinates: LocationDetails["coordinates"],
): MobileSpot {
  if (typeof input !== "object" || input === null || !("action" in input)) {
    throw new RangeError("Choose a valid mobile spot action.");
  }
  if (input.action === "hide") {
    if (current === undefined || current === null) {
      throw new RangeError("There is no verified spot to hide.");
    }
    return { ...current, visible: false };
  }
  if (
    input.action !== "verify" ||
    !("source" in input) ||
    typeof input.source !== "string" ||
    input.source.trim() === "" ||
    !("verifiedOn" in input) ||
    typeof input.verifiedOn !== "string"
  ) {
    throw new RangeError(
      "Provide a source and verification date for the spot.",
    );
  }
  if (format !== "mobile" || coordinates === null) {
    throw new RangeError(
      "Choose mobile format and enter both coordinates before verifying a spot.",
    );
  }
  validateVerifiedDate(input.verifiedOn, "Mobile spot verification date");
  return {
    visible: true,
    source: input.source.trim(),
    verifiedOn: input.verifiedOn,
    verifiedCoordinates: { ...coordinates },
  };
}

export async function saveLocationDraft(
  deps: LocationDraftDependencies,
  request: Request,
  input: unknown,
): Promise<LocationDraftResult> {
  await requireRequestPermission(
    deps.access,
    deps.verifier,
    request,
    "shop:edit",
  );
  if (typeof input !== "object" || input === null) {
    return {
      ok: false,
      errors: { form: "Submitted location data is not valid." },
    };
  }
  const fields = input as Record<string, unknown>;
  const requestedId = text(fields.id);
  const shopId = text(fields.shopId);
  const type = text(fields.type);
  const streetLine1 = orNull(text(fields.streetLine1));
  const streetLine2 = orNull(text(fields.streetLine2));
  const postalCode = orNull(text(fields.postalCode));
  const latitudeText = text(fields.latitude);
  const longitudeText = text(fields.longitude);
  const website = text(fields.website);
  const hoursInfoUrl = text(fields.hoursInfoUrl);
  const errors: LocationDraftErrors = {};
  let format: LocationFormat | undefined;
  if (fields.format !== undefined) {
    try {
      validateLocationFormat(fields.format);
      format = fields.format;
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      errors.format = error.message;
    }
  }
  let regularHours: LocationDetails["regularHours"] = null;
  if (fields.regularHours !== undefined) {
    try {
      regularHours = parseRegularHours(fields.regularHours);
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      errors.regularHours = error.message;
    }
  }
  if (
    fields.hoursInfoUrl !== undefined &&
    (typeof fields.hoursInfoUrl !== "string" ||
      (hoursInfoUrl !== "" &&
        (!URL.canParse(hoursInfoUrl) ||
          new URL(hoursInfoUrl).protocol !== "https:")))
  ) {
    errors.hoursInfoUrl = "Hours information URL must be a valid HTTPS URL.";
  }
  const hasGeography =
    fields.regionId !== undefined || fields.cityId !== undefined;
  const regionId = text(fields.regionId);
  const cityId = text(fields.cityId);

  if (shopId === "" || (await deps.repositories.shops.get(shopId)) === null) {
    errors.shopId = "Choose an existing shop.";
  }
  if (!LOCATION_TYPES.includes(type)) {
    errors.type = "Choose a valid location type.";
  }
  let coordinates: LocationDetails["coordinates"] = null;
  if (latitudeText !== "" || longitudeText !== "") {
    const latitude = parseCoordinate(latitudeText, 90);
    const longitude = parseCoordinate(longitudeText, 180);
    if (latitudeText === "" || longitudeText === "") {
      errors[latitudeText === "" ? "latitude" : "longitude"] =
        "Enter both latitude and longitude.";
    }
    if (latitudeText !== "" && latitude === null) {
      errors.latitude = "Latitude must be between -90 and 90.";
    }
    if (longitudeText !== "" && longitude === null) {
      errors.longitude = "Longitude must be between -180 and 180.";
    }
    if (latitude !== null && longitude !== null) {
      coordinates = { latitude, longitude };
    }
  }
  if (website !== "" && !URL.canParse(website)) {
    errors.website = "Website URL must be a valid HTTPS URL.";
  } else if (website !== "" && new URL(website).protocol !== "https:") {
    errors.website = "Website URL must be a valid HTTPS URL.";
  }
  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  const existing =
    requestedId === ""
      ? null
      : await deps.repositories.locations.get(requestedId);
  if (requestedId !== "" && (existing === null || existing.shopId !== shopId)) {
    return { ok: false, errors: { form: "Location not found." } };
  }
  const base: LocationDetails = existing?.draft ?? {
    regionId: deps.defaults.regionId,
    cityId: deps.defaults.cityId,
    neighborhoodId: null,
    type: "cafe",
    coordinates: null,
    address: null,
    links: null,
    hoursInfoUrl: null,
    regularHours: null,
    roasters: null,
    coffeeOptions: null,
    nonCoffeeDrinks: null,
    food: null,
    sources: null,
  };
  let mobileSpot = base.mobileSpot;
  if (fields.mobileSpotAction !== undefined) {
    try {
      mobileSpot = updateMobileSpot(
        fields.mobileSpotAction,
        base.mobileSpot,
        format ?? base.format,
        coordinates,
      );
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      return { ok: false, errors: { mobileSpot: error.message } };
    }
  }
  const geographyChanged =
    hasGeography && (regionId !== base.regionId || cityId !== base.cityId);
  if (
    hasGeography &&
    (regionId === "" ||
      cityId === "" ||
      ((existing === null || geographyChanged) &&
        (!Object.hasOwn(deps.geography, regionId) ||
          !deps.geography[regionId].includes(cityId))))
  ) {
    return {
      ok: false,
      errors: { cityId: "Choose a configured city and region." },
    };
  }
  if (
    geographyChanged &&
    base.neighborhoodId !== null &&
    fields.clearNeighborhood !== true
  ) {
    return {
      ok: false,
      errors: {
        cityId: "Confirm clearing the neighborhood before changing the city.",
      },
    };
  }
  const historicalNote =
    "Geography was changed manually; the source's geography values are historical.";
  const sources = geographyChanged
    ? (base.sources?.map((source) => {
        const affected =
          (regionId !== base.regionId && source.fields.includes("regionId")) ||
          (cityId !== base.cityId && source.fields.includes("cityId")) ||
          (base.neighborhoodId !== null &&
            source.fields.includes("neighborhoodId"));
        if (!affected || source.verificationNote?.includes(historicalNote))
          return source;
        return {
          ...source,
          verificationNote: [source.verificationNote, historicalNote]
            .filter(Boolean)
            .join(" "),
        };
      }) ?? null)
    : base.sources;
  const id = existing?.id ?? deps.newId();
  await deps.repositories.locations.save({
    id,
    shopId,
    draft: {
      ...base,
      regionId: hasGeography ? regionId : base.regionId,
      cityId: hasGeography ? cityId : base.cityId,
      neighborhoodId: geographyChanged ? null : base.neighborhoodId,
      sources,
      regularHours:
        fields.regularHours === undefined ? base.regularHours : regularHours,
      hoursInfoUrl:
        fields.hoursInfoUrl === undefined
          ? base.hoursInfoUrl
          : orNull(hoursInfoUrl),
      type: type as LocationType,
      ...(format === undefined ? {} : { format }),
      ...(mobileSpot === undefined ? {} : { mobileSpot }),
      coordinates,
      address:
        streetLine1 === null && streetLine2 === null && postalCode === null
          ? null
          : { streetLine1, streetLine2, postalCode },
      links:
        website === "" ? null : { website, other: base.links?.other ?? [] },
    },
    published: existing?.published ?? null,
  });
  return { ok: true, id };
}
