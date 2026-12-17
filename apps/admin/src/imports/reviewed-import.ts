import {
  type LocationDetails,
  type LocationSourceField,
  type LocationType,
  publishLocationDetails,
} from "../domain/location";
import { publishShopDetails, type ShopDetails } from "../domain/shop";
import type { SourceReference } from "../domain/sources";

export interface PreparedShop {
  readonly shop: ShopDetails;
  readonly locations: readonly LocationDetails[];
}

type Geography = Readonly<Record<string, readonly string[]>>;
type SourceField = "name" | "links" | LocationSourceField;

function object(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new RangeError("Import preview is invalid.");
  }
  return value as Record<string, unknown>;
}

function list(value: unknown): unknown[] {
  if (!Array.isArray(value)) {
    throw new RangeError("Import preview is invalid.");
  }
  return value;
}

function text(value: unknown): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new RangeError("Import preview is invalid.");
  }
  return value.trim();
}

function optionalText(value: unknown): string | null {
  return value === undefined || value === null || value === ""
    ? null
    : text(value);
}

function locationType(value: unknown): LocationType {
  switch (value) {
    case "cafe":
    case "bakery":
    case "mobile coffee":
    case "coffee roaster":
      return value;
    default:
      throw new RangeError("Import preview is invalid.");
  }
}

function sourceReferences<Field extends SourceField>(
  original: Record<string, unknown>,
  release: string,
  fields: readonly Field[],
): SourceReference<Field>[] {
  const recordId = optionalText(original.source_id);
  if (recordId === null) {
    return [
      {
        name: "Manual review",
        url: null,
        recordId: null,
        release: null,
        license: null,
        verifiedOn: null,
        fields,
      },
    ];
  }
  const sources = list(original.sources)
    .map(object)
    .filter((source) => source.property === "" || source.property === null);
  if (sources.length === 0) {
    throw new RangeError("Import source information is missing.");
  }
  return sources.map((source) => {
    const providerRecordId = optionalText(source.record_id);
    const sourceProperty = optionalText(source.property);
    const sourceUpdatedAt = optionalText(source.update_time);
    const sourceVersion = optionalText(source.version);
    const license = optionalText(source.license);
    if (license === null) {
      throw new RangeError("Import source license is missing.");
    }
    return {
      name: `Overture Places (${text(source.dataset)})`,
      url: "https://docs.overturemaps.org/guides/places/",
      recordId,
      release,
      license,
      verifiedOn: null,
      fields,
      ...(providerRecordId === null ? {} : { providerRecordId }),
      ...(sourceProperty === null ? {} : { sourceProperty }),
      ...(sourceUpdatedAt === null ? {} : { sourceUpdatedAt }),
      ...(sourceVersion === null ? {} : { sourceVersion }),
    };
  });
}

function verificationSource<Field extends SourceField>(
  value: unknown,
  name: string,
  fields: readonly Field[],
): SourceReference<Field> {
  const verification = object(value);
  const sourceUrl = text(verification.source_url);
  const checkedOn = optionalText(verification.checked_on);
  const license = optionalText(verification.license);
  const status = optionalText(verification.status);
  const note = optionalText(verification.note);
  const attribution = optionalText(verification.attribution);
  return {
    name,
    url: sourceUrl,
    recordId: null,
    release: null,
    license,
    verifiedOn: checkedOn,
    fields,
    ...(status === null ? {} : { verificationStatus: status }),
    ...(note === null ? {} : { verificationNote: note }),
    ...(attribution === null ? {} : { attribution }),
  };
}

function addressDetails(value: unknown): LocationDetails["address"] {
  if (value === null) return null;
  const address = object(value);
  return {
    streetLine1: optionalText(address.streetLine1),
    streetLine2: optionalText(address.streetLine2),
    postalCode: optionalText(address.postalCode),
  };
}

function prepareLocation(
  candidate: Record<string, unknown>,
  release: string,
  geography: Geography,
): LocationDetails {
  const proposed = object(candidate.proposed);
  const original = object(candidate.original);
  if (
    candidate.location_source !== undefined &&
    candidate.location_source !== "manual_review"
  ) {
    throw new RangeError("Import location source is invalid.");
  }
  const regionId = text(proposed.regionId);
  const cityId = text(proposed.cityId);
  if (!geography[regionId]?.includes(cityId)) {
    throw new RangeError("Import geography is not configured.");
  }
  const type = locationType(proposed.type);
  let coordinates: LocationDetails["coordinates"] = null;
  if (proposed.coordinates !== null) {
    const point = object(proposed.coordinates);
    if (
      typeof point.latitude !== "number" ||
      typeof point.longitude !== "number"
    ) {
      throw new RangeError("Import preview is invalid.");
    }
    coordinates = { latitude: point.latitude, longitude: point.longitude };
  }
  const addresses = list(original.addresses);
  const firstAddress = addresses.length === 0 ? null : object(addresses[0]);
  const streetLine1 =
    firstAddress === null ? null : optionalText(firstAddress.freeform);
  const postalCode =
    firstAddress === null ? null : optionalText(firstAddress.postcode);
  const address =
    streetLine1 === null && postalCode === null
      ? null
      : { streetLine1, streetLine2: null, postalCode };
  const hasEditedAddress = proposed.address !== undefined;
  const proposedAddress = hasEditedAddress
    ? addressDetails(proposed.address)
    : address;
  const website = optionalText(proposed.website);
  const socials =
    original.socials === null || original.socials === undefined
      ? []
      : list(original.socials).map((value, index) => {
          const url = text(value);
          const label =
            URL.canParse(url) && new URL(url).hostname.endsWith("facebook.com")
              ? "Facebook"
              : `Social ${index + 1}`;
          return { label, url };
        });
  const links =
    website === null && socials.length === 0
      ? null
      : { website, other: socials };
  const manualLocation =
    candidate.location_source === "manual_review" ||
    optionalText(original.source_id) === null;
  const sourceWebsites =
    original.websites === null || original.websites === undefined
      ? []
      : list(original.websites);
  const reviewedWebsite =
    !manualLocation && website !== null && !sourceWebsites.includes(website);
  const osmCoordinates =
    original.coordinate_verification !== undefined &&
    coordinates !== null &&
    original.latitude === coordinates.latitude &&
    original.longitude === coordinates.longitude;
  const editedCoordinates =
    coordinates !== null &&
    (original.latitude !== coordinates.latitude ||
      original.longitude !== coordinates.longitude);
  const fields: LocationSourceField[] = [
    "type",
    ...(coordinates === null || osmCoordinates || editedCoordinates
      ? []
      : (["coordinates"] as const)),
    ...(proposedAddress === null || hasEditedAddress
      ? []
      : (["address"] as const)),
    ...(links === null || (reviewedWebsite && socials.length === 0)
      ? []
      : (["links"] as const)),
  ];
  const sources = sourceReferences(
    candidate.location_source === "manual_review"
      ? { ...original, source_id: null }
      : original,
    release,
    fields,
  ).map((source) =>
    reviewedWebsite && socials.length > 0
      ? {
          ...source,
          verificationNote: "Source attribution applies to social links only.",
        }
      : source,
  );
  if (reviewedWebsite) {
    sources.push({
      name: "Manual review",
      url: null,
      recordId: null,
      release: null,
      license: null,
      verifiedOn: null,
      fields: ["links"],
      verificationNote: "Website reviewed separately from source links.",
    });
  }
  if (original.location_verification !== undefined) {
    const verification = object(original.location_verification);
    sources.push(
      verificationSource(
        verification,
        "Shop-controlled location verification",
        verification.coordinates_verified === true
          ? ["address", "coordinates"]
          : ["address"],
      ),
    );
  }
  if (hasEditedAddress) {
    sources.push({
      name: "User-provided address",
      url: null,
      recordId: null,
      release: null,
      license: null,
      verifiedOn: null,
      fields: ["address"],
    });
  }
  if (osmCoordinates) {
    const verification = object(original.coordinate_verification);
    sources.push({
      ...verificationSource(verification, "OpenStreetMap", ["coordinates"]),
      license: optionalText(verification.license) ?? "ODbL 1.0",
    });
  }
  if (editedCoordinates) {
    sources.push({
      name: "User-provided coordinates",
      url: null,
      recordId: null,
      release: null,
      license: null,
      verifiedOn: null,
      fields: ["coordinates"],
    });
  }
  const draft: LocationDetails = {
    regionId,
    cityId,
    neighborhoodId: null,
    type,
    coordinates,
    address: proposedAddress,
    links,
    hoursInfoUrl: null,
    regularHours: null,
    roasters: null,
    coffeeOptions: null,
    nonCoffeeDrinks: null,
    food: null,
    sources,
  };
  publishLocationDetails({
    id: "validation",
    shopId: "validation",
    draft,
    published: null,
  });
  return draft;
}

export function prepareReviewedImport(
  input: unknown,
  geography: Geography,
): readonly PreparedShop[] {
  const preview = object(input);
  const release = text(object(preview.sourceMetadata).release);
  const groups = list(preview.groups);
  if (groups.length === 0) {
    throw new RangeError("Import preview is invalid.");
  }
  return groups.map((value) => {
    const group = object(value);
    if (group.existingShopId !== null) {
      throw new RangeError("Import only supports new shops.");
    }
    if (
      group.name_source !== undefined &&
      group.name_source !== "manual_review"
    ) {
      throw new RangeError("Import shop name source is invalid.");
    }
    const candidates = list(group.candidates).map(object);
    const included = candidates.filter(
      (candidate) =>
        candidate.import_decision === undefined ||
        candidate.import_decision === "include",
    );
    if (included.length === 0) {
      throw new RangeError("Import preview is invalid.");
    }
    const duplicates = new Map<number, Record<string, unknown>[]>();
    for (const candidate of candidates) {
      if (included.includes(candidate)) continue;
      const decision = text(candidate.import_decision);
      const match = /^exclude_duplicate_of_input_(\d+)$/.exec(decision);
      const target = match === null ? undefined : Number(match[1]);
      const original = object(candidate.original);
      const matched = included.find((item) => item.inputIndex === target);
      if (
        target === undefined ||
        matched === undefined ||
        matched.location_source === "manual_review" ||
        object(matched.proposed).address !== undefined ||
        JSON.stringify(original.addresses) !==
          JSON.stringify(object(matched.original).addresses)
      ) {
        throw new RangeError("Duplicate import reference is invalid.");
      }
      duplicates.set(target, [...(duplicates.get(target) ?? []), original]);
    }
    const first = object(included[0].original);
    const shop: ShopDetails = {
      name: text(group.proposedShopName),
      links: null,
      sources: sourceReferences(
        group.name_source === "manual_review"
          ? { ...first, source_id: null }
          : first,
        release,
        ["name"],
      ),
    };
    publishShopDetails({ id: "validation", draft: shop, published: null });
    return {
      shop,
      locations: included.map((candidate) => {
        const location = prepareLocation(candidate, release, geography);
        const extra = duplicates.get(Number(candidate.inputIndex)) ?? [];
        return {
          ...location,
          sources: [
            ...(location.sources ?? []),
            ...extra.flatMap((original) =>
              sourceReferences(original, release, ["address"]),
            ),
          ],
        };
      }),
    };
  });
}
