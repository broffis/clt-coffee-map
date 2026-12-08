import { describe, expect, it } from "vitest";
import { prepareReviewedImport } from "../src/imports/reviewed-import";

const geography = { "region-1": ["city-1"] };
const preview = {
  sourceMetadata: { release: "2026-11" },
  groups: [
    {
      proposedShopName: "Example Coffee",
      existingShopId: null,
      candidates: [
        {
          inputIndex: 0,
          proposed: {
            regionId: "region-1",
            cityId: "city-1",
            type: "cafe",
            coordinates: { latitude: 35.2, longitude: -80.8 },
            website: "https://example.test",
          },
          original: {
            source_id: "source-1",
            latitude: 35.2,
            longitude: -80.8,
            addresses: [{ freeform: "1 Main St", postcode: "28202" }],
            socials: ["https://facebook.com/example"],
            sources: [
              {
                dataset: "meta",
                license: "CDLA-Permissive-2.0",
                record_id: "provider-record",
                property: "",
                update_time: "2026-11-02T00:00:00Z",
                version: "2026-11-02",
              },
            ],
            coordinate_verification: {
              source_url: "https://www.openstreetmap.org/node/1",
              attribution: "OpenStreetMap contributors, ODbL 1.0",
            },
          },
        },
      ],
    },
  ],
};

describe("reviewed import preparation", () => {
  it("rejects malformed input rather than producing an import", () => {
    expect(() => prepareReviewedImport(null, geography)).toThrow(
      "Import preview is invalid.",
    );
  });

  it("prepares unpublished shop and location data with source references", () => {
    const result = prepareReviewedImport(preview, geography);
    expect(result).toHaveLength(1);
    expect(result[0].shop.name).toBe("Example Coffee");
    expect(result[0].locations[0]).toMatchObject({
      regionId: "region-1",
      cityId: "city-1",
      type: "cafe",
      address: { streetLine1: "1 Main St", postalCode: "28202" },
      coordinates: { latitude: 35.2, longitude: -80.8 },
      links: {
        website: "https://example.test",
        other: [{ label: "Facebook", url: "https://facebook.com/example" }],
      },
    });
    expect(result[0].locations[0].sources).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          recordId: "source-1",
          release: "2026-11",
          providerRecordId: "provider-record",
          sourceUpdatedAt: "2026-11-02T00:00:00Z",
          sourceVersion: "2026-11-02",
        }),
        expect.objectContaining({
          name: "OpenStreetMap",
          license: "ODbL 1.0",
          fields: ["coordinates"],
          attribution: "OpenStreetMap contributors, ODbL 1.0",
        }),
      ]),
    );
    expect(result[0].locations[0].sources).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: "Overture Places (meta)",
          fields: expect.arrayContaining(["coordinates"]),
        }),
      ]),
    );
  });

  it("rejects geography not authorized by server configuration", () => {
    expect(() =>
      prepareReviewedImport(preview, { "region-1": ["city-2"] }),
    ).toThrow("Import geography is not configured.");
  });

  it("keeps duplicate source provenance while creating one location", () => {
    const candidate = preview.groups[0].candidates[0];
    const duplicate = {
      ...candidate,
      inputIndex: 1,
      import_decision: "exclude_duplicate_of_input_0",
      original: { ...candidate.original, source_id: "source-2" },
    };
    const result = prepareReviewedImport(
      {
        ...preview,
        groups: [{ ...preview.groups[0], candidates: [candidate, duplicate] }],
      },
      geography,
    );
    expect(result[0].locations).toHaveLength(1);
    expect(result[0].locations[0].sources).toContainEqual(
      expect.objectContaining({ recordId: "source-2", fields: ["address"] }),
    );
  });

  it("rejects a duplicate referring to a missing location", () => {
    const candidate = preview.groups[0].candidates[0];
    expect(() =>
      prepareReviewedImport(
        {
          ...preview,
          groups: [
            {
              ...preview.groups[0],
              candidates: [
                candidate,
                {
                  ...candidate,
                  inputIndex: 1,
                  import_decision: "exclude_duplicate_of_input_2",
                },
              ],
            },
          ],
        },
        geography,
      ),
    ).toThrow("Duplicate import reference is invalid.");
  });

  it("rejects duplicate attribution when the target address was edited", () => {
    const candidate = preview.groups[0].candidates[0];
    const edited = {
      ...candidate,
      proposed: {
        ...candidate.proposed,
        address: { streetLine1: "2 Main St", postalCode: "28203" },
      },
    };
    const duplicate = {
      ...candidate,
      inputIndex: 1,
      import_decision: "exclude_duplicate_of_input_0",
    };
    expect(() =>
      prepareReviewedImport(
        {
          ...preview,
          groups: [{ ...preview.groups[0], candidates: [edited, duplicate] }],
        },
        geography,
      ),
    ).toThrow("Duplicate import reference is invalid.");
  });

  it("does not attribute coordinates or addresses to status-only sources", () => {
    const candidate = preview.groups[0].candidates[0];
    const statusSource = {
      dataset: "signal-provider",
      license: "CDLA-Permissive-2.0",
      property: "/properties/operating_status",
    };
    const result = prepareReviewedImport(
      {
        ...preview,
        groups: [
          {
            ...preview.groups[0],
            candidates: [
              {
                ...candidate,
                original: {
                  ...candidate.original,
                  sources: [...candidate.original.sources, statusSource],
                },
              },
            ],
          },
        ],
      },
      geography,
    );
    expect(result[0].locations[0].sources).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "Overture Places (signal-provider)" }),
      ]),
    );
  });

  it("attributes an explicitly edited address to the editor", () => {
    const candidate = preview.groups[0].candidates[0];
    const result = prepareReviewedImport(
      {
        ...preview,
        groups: [
          {
            ...preview.groups[0],
            candidates: [
              {
                ...candidate,
                proposed: {
                  ...candidate.proposed,
                  address: {
                    streetLine1: "2 Main St",
                    streetLine2: "Suite 4",
                    postalCode: "28203",
                  },
                },
              },
            ],
          },
        ],
      },
      geography,
    );
    const sources = result[0].locations[0].sources ?? [];
    expect(result[0].locations[0].address).toEqual({
      streetLine1: "2 Main St",
      streetLine2: "Suite 4",
      postalCode: "28203",
    });
    expect(sources).toContainEqual(
      expect.objectContaining({
        name: "User-provided address",
        fields: ["address"],
      }),
    );
    expect(sources).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: "Overture Places (meta)",
          fields: expect.arrayContaining(["address"]),
        }),
      ]),
    );
  });

  it("does not attribute manually reviewed locations to an unrelated source record", () => {
    const candidate = preview.groups[0].candidates[0];
    const result = prepareReviewedImport(
      {
        ...preview,
        groups: [
          {
            ...preview.groups[0],
            candidates: [{ ...candidate, location_source: "manual_review" }],
          },
        ],
      },
      geography,
    );
    const sources = result[0].locations[0].sources ?? [];
    expect(sources).toContainEqual(
      expect.objectContaining({
        name: "Manual review",
        fields: expect.arrayContaining(["address", "type", "links"]),
      }),
    );
    expect(sources).toContainEqual(
      expect.objectContaining({
        name: "OpenStreetMap",
        fields: ["coordinates"],
      }),
    );
    expect(sources).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "Overture Places (meta)" }),
      ]),
    );
    expect(result[0].shop.sources).toContainEqual(
      expect.objectContaining({ recordId: "source-1", fields: ["name"] }),
    );
  });

  it("attributes a changed website to review while preserving social-link provenance", () => {
    const candidate = preview.groups[0].candidates[0];
    const result = prepareReviewedImport(
      {
        ...preview,
        groups: [
          {
            ...preview.groups[0],
            candidates: [
              {
                ...candidate,
                original: {
                  ...candidate.original,
                  websites: ["http://example.test"],
                },
              },
            ],
          },
        ],
      },
      geography,
    );
    expect(result[0].locations[0].sources).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: "Manual review",
          fields: ["links"],
          verificationNote: "Website reviewed separately from source links.",
        }),
        expect.objectContaining({
          name: "Overture Places (meta)",
          fields: expect.arrayContaining(["links"]),
          verificationNote: "Source attribution applies to social links only.",
        }),
      ]),
    );
  });

  it("does not attribute a changed website without social links to Overture", () => {
    const candidate = preview.groups[0].candidates[0];
    const result = prepareReviewedImport(
      {
        ...preview,
        groups: [
          {
            ...preview.groups[0],
            candidates: [
              {
                ...candidate,
                original: {
                  ...candidate.original,
                  websites: ["http://example.test"],
                  socials: [],
                },
              },
            ],
          },
        ],
      },
      geography,
    );
    expect(result[0].locations[0].sources).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: "Overture Places (meta)",
          fields: expect.arrayContaining(["links"]),
        }),
      ]),
    );
  });

  it("rejects unknown location provenance decisions", () => {
    const candidate = preview.groups[0].candidates[0];
    expect(() =>
      prepareReviewedImport(
        {
          ...preview,
          groups: [
            {
              ...preview.groups[0],
              candidates: [{ ...candidate, location_source: "unknown" }],
            },
          ],
        },
        geography,
      ),
    ).toThrow("Import location source is invalid.");
  });

  it("attributes a manually edited shop name to review rather than Overture", () => {
    const result = prepareReviewedImport(
      {
        ...preview,
        groups: [{ ...preview.groups[0], name_source: "manual_review" }],
      },
      geography,
    );
    expect(result[0].shop.sources).toEqual([
      expect.objectContaining({ name: "Manual review", fields: ["name"] }),
    ]);
  });

  it("rejects unknown shop name provenance decisions", () => {
    expect(() =>
      prepareReviewedImport(
        {
          ...preview,
          groups: [{ ...preview.groups[0], name_source: "unknown" }],
        },
        geography,
      ),
    ).toThrow("Import shop name source is invalid.");
  });

  it("preserves shop-controlled verification metadata", () => {
    const candidate = preview.groups[0].candidates[0];
    const result = prepareReviewedImport(
      {
        ...preview,
        groups: [
          {
            ...preview.groups[0],
            candidates: [
              {
                ...candidate,
                original: {
                  ...candidate.original,
                  location_verification: {
                    checked_on: "2026-12-01",
                    status: "address_needs_review",
                    source_url: "https://shop.example/visit",
                    note: "Suite is not confirmed.",
                    coordinates_verified: false,
                  },
                },
              },
            ],
          },
        ],
      },
      geography,
    );

    expect(result[0].locations[0].sources).toContainEqual(
      expect.objectContaining({
        name: "Shop-controlled location verification",
        url: "https://shop.example/visit",
        verifiedOn: "2026-12-01",
        verificationStatus: "address_needs_review",
        verificationNote: "Suite is not confirmed.",
        fields: ["address"],
      }),
    );
  });

  it("does not attribute an edited point to either source", () => {
    const candidate = preview.groups[0].candidates[0];
    const result = prepareReviewedImport(
      {
        ...preview,
        groups: [
          {
            ...preview.groups[0],
            candidates: [
              {
                ...candidate,
                proposed: {
                  ...candidate.proposed,
                  coordinates: { latitude: 35.1, longitude: -80.8 },
                },
              },
            ],
          },
        ],
      },
      geography,
    );
    const sources = result[0].locations[0].sources ?? [];
    expect(sources).toContainEqual(
      expect.objectContaining({
        name: "User-provided coordinates",
        fields: ["coordinates"],
      }),
    );
    expect(sources).not.toContainEqual(
      expect.objectContaining({ name: "OpenStreetMap" }),
    );
    expect(sources).not.toContainEqual(
      expect.objectContaining({
        name: "Overture Places (meta)",
        fields: expect.arrayContaining(["coordinates"]),
      }),
    );
  });

  it("rejects Overture records without a source license", () => {
    const candidate = preview.groups[0].candidates[0];
    expect(() =>
      prepareReviewedImport(
        {
          ...preview,
          groups: [
            {
              ...preview.groups[0],
              candidates: [
                {
                  ...candidate,
                  original: {
                    ...candidate.original,
                    sources: [{ dataset: "meta", property: "", license: null }],
                  },
                },
              ],
            },
          ],
        },
        geography,
      ),
    ).toThrow("Import source license is missing.");
  });

  it("rejects unsupported types and insecure websites", () => {
    const candidate = preview.groups[0].candidates[0];
    for (const proposed of [
      { ...candidate.proposed, type: "unknown" },
      { ...candidate.proposed, website: "http://example.test" },
    ]) {
      expect(() =>
        prepareReviewedImport(
          {
            ...preview,
            groups: [
              {
                ...preview.groups[0],
                candidates: [{ ...candidate, proposed }],
              },
            ],
          },
          geography,
        ),
      ).toThrow();
    }
  });
});
