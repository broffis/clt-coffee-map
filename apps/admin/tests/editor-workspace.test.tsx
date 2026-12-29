import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { CandidateLoadOutcome } from "../src/editor/candidate-client";
import type { SaveOutcome } from "../src/editor/draft-request";
import { EditorWorkspace } from "../src/editor/EditorWorkspace";
import type { LoadOutcome } from "../src/editor/editor-records-client";
import type { PublicationOutcome } from "../src/editor/publication-client";
import type {
  VerificationEvent,
  VerificationInput,
  VerificationOutcome,
} from "../src/editor/verification-client";

const records = {
  geography: { "North Carolina": ["Charlotte"] },
  shops: [
    {
      id: "s1",
      name: "Bean There",
      website: "https://bean.example.test",
      published: false,
      locations: [
        {
          id: "l1",
          published: false,
          cityId: "Charlotte",
          regionId: "North Carolina",
          neighborhoodId: null,
          type: "cafe",
          streetLine1: "1 Main St",
          streetLine2: "",
          postalCode: "28202",
          latitude: "35.2",
          longitude: "-80.8",
          website: "",
          hoursInfoUrl: "",
          regularHours: null,
        },
      ],
    },
  ],
};

function setup(
  options: {
    load?: () => Promise<LoadOutcome>;
    saveShop?: () => Promise<{ ok: true; id?: string }>;
    saveLocation?: () => Promise<{ ok: true; id?: string }>;
    updatePublication?: () => Promise<PublicationOutcome>;
    loadCandidates?: () => Promise<CandidateLoadOutcome>;
    reviewCandidate?: () => Promise<SaveOutcome>;
    verify?: (input: VerificationInput) => Promise<VerificationOutcome>;
    loadHistory?: () => Promise<
      | { ok: true; events: readonly VerificationEvent[] }
      | { ok: false; message: string }
    >;
  } = {},
) {
  const load = vi.fn(options.load ?? (async () => ({ ok: true, records })));
  const saveShop = vi.fn(options.saveShop ?? (async () => ({ ok: true })));
  const saveLocation = vi.fn(
    options.saveLocation ?? (async () => ({ ok: true })),
  );
  const updatePublication = vi.fn(
    options.updatePublication ?? (async () => ({ ok: true })),
  );
  render(
    <EditorWorkspace
      load={load as never}
      saveShop={saveShop as never}
      saveLocation={saveLocation as never}
      updatePublication={updatePublication as never}
      loadCandidates={options.loadCandidates as never}
      reviewCandidate={options.reviewCandidate as never}
      verify={options.verify}
      loadHistory={options.loadHistory}
    />,
  );
  return { load, saveShop, saveLocation, updatePublication };
}

async function expandLocation(name = "Location 1 Main St") {
  const card = await screen.findByRole("article", { name });
  const summary = card.querySelector("summary");
  if (summary === null) throw new Error("Location summary not found");
  fireEvent.click(summary);
}

describe("EditorWorkspace", () => {
  it("passes the current draft shop type into the editor", async () => {
    setup({
      load: async () => ({
        ok: true,
        records: {
          ...records,
          shops: [{ ...records.shops[0], type: "bakery" }],
        },
      }),
    });
    fireEvent.click(
      await screen.findByRole("button", { name: "Edit shop Bean There" }),
    );
    expect(screen.getByLabelText("Shop type")).toHaveValue("bakery");
  });

  it("expands a location to show its hours, website, and actions", async () => {
    const location = records.shops[0].locations[0];
    setup({
      load: async () => ({
        ok: true,
        records: {
          ...records,
          shops: [
            {
              ...records.shops[0],
              locations: [
                {
                  ...location,
                  cityId: "sc-rock-hill",
                  streetLine2: "Suite 2",
                  website: "https://location.example.test",
                  regularHours: {
                    timeZone: "America/New_York",
                    source: {
                      url: "https://location.example.test/hours",
                      verifiedOn: "2026-01-01",
                    },
                    days: {
                      monday: {
                        status: "open",
                        periods: [
                          {
                            opensAt: "08:00",
                            closesAt: "12:00",
                            closesNextDay: false,
                          },
                          {
                            opensAt: "20:00",
                            closesAt: "02:00",
                            closesNextDay: true,
                          },
                        ],
                      },
                      tuesday: { status: "closed" },
                      wednesday: { status: "unknown" },
                      thursday: { status: "unknown" },
                      friday: { status: "unknown" },
                      saturday: { status: "unknown" },
                      sunday: { status: "unknown" },
                    },
                  },
                },
              ],
            },
          ],
        },
      }),
    });
    const card = await screen.findByRole("article", {
      name: "Location 1 Main St",
    });
    expect(card).toHaveTextContent("1 Main St");
    expect(card).toHaveTextContent("Suite 2");
    expect(card).toHaveTextContent("Rock-Hill, SC 28202");
    expect(
      within(card).queryByRole("button", { name: "Publish" }),
    ).not.toBeVisible();
    fireEvent.click(within(card).getByText(/1 Main St/));
    expect(within(card).getByRole("button", { name: "Publish" })).toBeVisible();
    expect(
      within(card).getByRole("link", { name: /location\.example\.test/ }),
    ).toHaveAttribute("href", "https://location.example.test");
    expect(within(card).getByText(/08:00.*12:00/)).toHaveTextContent("20:00");
    expect(within(card).getByText(/08:00.*12:00/)).toHaveTextContent(
      "next day",
    );
    expect(within(card).getByText(/Tuesday/)).toHaveTextContent("Closed");
    expect(within(card).getByText(/Wednesday/)).toHaveTextContent("Unknown");
    expect(within(card).getByText(/America\/New_York/)).toBeVisible();
  });

  it("shows unknown hours and falls back to the shop website", async () => {
    setup();
    const card = await screen.findByRole("article", {
      name: "Location 1 Main St",
    });
    fireEvent.click(within(card).getByText(/1 Main St/));
    expect(within(card).getByText(/hours unknown/i)).toBeVisible();
    expect(
      within(card).getByRole("link", { name: /bean\.example\.test/ }),
    ).toHaveAttribute("href", "https://bean.example.test");
  });

  it("does not invent a state or website when those values are absent", async () => {
    setup({
      load: async () => ({
        ok: true,
        records: {
          ...records,
          shops: [{ ...records.shops[0], website: "" }],
        },
      }),
    });
    const card = await screen.findByRole("article", {
      name: "Location 1 Main St",
    });
    expect(card).toHaveTextContent("Charlotte 28202");
    await expandLocation();
    expect(within(card).getByText("Website unavailable.")).toBeVisible();
    expect(within(card).queryByRole("link")).not.toBeInTheDocument();
  });

  it("reopens a shop with its saved logo selection", async () => {
    const logo = {
      id: "p1",
      alt: "Logo",
      variants: [{ width: 480, height: 320, key: "photos/p1/480.webp" }],
    };
    render(
      <EditorWorkspace
        load={async () => ({
          ok: true,
          records: {
            ...records,
            shops: [{ ...records.shops[0], photos: [logo], logoPhotoId: "p1" }],
          },
        })}
        saveShop={async () => ({ ok: true })}
        saveLocation={async () => ({ ok: true })}
        updatePublication={async () => ({ ok: true })}
        uploadPhoto={async () => ({ ok: false, message: "Not used" })}
      />,
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Edit shop Bean There" }),
    );
    expect(screen.getByLabelText("Company logo")).toHaveValue("p1");
  });

  it("lists shops with their locations after loading", async () => {
    setup();

    expect(screen.getByText("Loading shops...")).toBeVisible();
    expect(await screen.findByText("Bean There")).toBeVisible();
    expect(screen.getByText(/1 Main St/)).toBeVisible();
    await expandLocation();
    expect(screen.getByRole("button", { name: "Publish" })).toBeVisible();
  });

  it("renders shops as styled cards with publication status and location cards", async () => {
    setup();

    expect(
      await screen.findByRole("article", { name: "Shop Bean There" }),
    ).toHaveClass("shop-card");
    const shopCard = screen.getByRole("article", { name: "Shop Bean There" });
    expect(shopCard).toHaveTextContent("Draft");
    expect(
      screen.getByRole("article", { name: "Location 1 Main St" }),
    ).toHaveClass("location-card");
  });

  it("distinguishes hidden shop snapshots from publicly visible shops in badges and filters", async () => {
    const first = records.shops[0];
    const location = first.locations[0];
    setup({
      load: async () => ({
        ok: true,
        records: {
          ...records,
          shops: [
            { ...first, name: "Hidden Shop", published: true },
            {
              ...first,
              id: "s2",
              name: "Visible Shop",
              published: true,
              locations: [
                { ...location, id: "l2", published: true, cityId: "Concord" },
                { ...location, id: "l3", published: false },
              ],
            },
          ],
        },
      }),
    });
    const hidden = await screen.findByRole("article", {
      name: "Shop Hidden Shop",
    });
    expect(within(hidden).getByText("Not publicly visible")).toBeVisible();
    expect(
      within(hidden).getByRole("button", { name: "Republish shop details" }),
    ).toBeVisible();
    const visible = screen.getByRole("article", { name: "Shop Visible Shop" });
    expect(within(visible).getAllByText("Published").length).toBeGreaterThan(0);

    fireEvent.change(screen.getByLabelText("Location status"), {
      target: { value: "draft" },
    });
    expect(
      within(
        screen.getByRole("article", { name: "Shop Visible Shop" }),
      ).getByText("Published"),
    ).toBeVisible();
    fireEvent.change(screen.getByLabelText("Shop status"), {
      target: { value: "hidden" },
    });
    expect(
      screen.getByRole("article", { name: "Shop Hidden Shop" }),
    ).toBeVisible();
    expect(
      screen.queryByRole("article", { name: "Shop Visible Shop" }),
    ).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Shop status"), {
      target: { value: "published" },
    });
    expect(
      screen.getByRole("article", { name: "Shop Visible Shop" }),
    ).toBeVisible();
    expect(
      screen.queryByRole("article", { name: "Shop Hidden Shop" }),
    ).not.toBeInTheDocument();
  });

  it("records shop and location confirmations only after explicit review", async () => {
    const verify = vi.fn(async () => ({ ok: true as const }));
    const confirm = vi
      .spyOn(window, "confirm")
      .mockReturnValueOnce(false)
      .mockReturnValue(true);
    setup({ verify });
    fireEvent.change(await screen.findByLabelText("Confirmation date"), {
      target: { value: "2026-12-16" },
    });
    fireEvent.click(
      await screen.findByRole("button", { name: /confirm all shops open/i }),
    );
    expect(verify).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: /confirm all shops open/i }),
    );
    await waitFor(() =>
      expect(verify).toHaveBeenCalledWith({
        kind: "shop-open",
        id: "s1",
        name: "Bean There",
        verifiedOn: "2026-12-16",
      }),
    );
    expect(await screen.findByText(/1 of 1 shops confirmed/i)).toBeVisible();
    await expandLocation();
    fireEvent.click(
      screen.getByRole("button", { name: /confirm address and coordinates/i }),
    );
    await waitFor(() =>
      expect(verify).toHaveBeenCalledWith({
        kind: "location",
        id: "l1",
        shopId: "s1",
        cityId: "Charlotte",
        verifiedOn: "2026-12-16",
        address: {
          streetLine1: "1 Main St",
          streetLine2: null,
          postalCode: "28202",
        },
        coordinates: { latitude: 35.2, longitude: -80.8 },
      }),
    );
    expect(confirm).toHaveBeenCalledTimes(3);
    confirm.mockRestore();
  });

  it("shows recorded confirmation snapshots without treating them as current values", async () => {
    setup({
      loadHistory: async () => ({
        ok: true,
        events: [
          {
            _id: "v1",
            kind: "shop-open",
            shopId: "s1",
            name: "Old name",
            verifiedOn: "2026-12-16",
            recordedAt: "2026-12-16T21:00:00Z",
          },
          {
            _id: "v2",
            kind: "location",
            shopId: "s1",
            locationId: "l1",
            cityId: "Charlotte",
            address: {
              streetLine1: "1 Main St",
              streetLine2: "Suite 2",
              postalCode: "28202",
            },
            coordinates: { latitude: 35, longitude: -80 },
            verifiedOn: "2026-12-16",
            recordedAt: "2026-12-16T21:01:00Z",
          },
        ],
      }),
    });

    fireEvent.click(
      await screen.findByRole("button", { name: "View confirmation history" }),
    );
    expect(await screen.findByText(/Old name.*2026-12-16/)).toBeVisible();
    expect(
      screen.getByText(/1 Main St, Suite 2, Charlotte, 28202.*35, -80/),
    ).toBeVisible();
    expect(screen.getByText(/snapshots.*may have changed/i)).toBeVisible();
  });

  it("reports partial shop confirmation failures without claiming completion", async () => {
    vi.spyOn(window, "confirm").mockReturnValueOnce(true);
    const verify = vi
      .fn()
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({
        ok: false,
        message: "The confirmation outcome is uncertain.",
      });
    setup({
      verify,
      load: async () => ({
        ok: true,
        records: {
          ...records,
          shops: [
            records.shops[0],
            { ...records.shops[0], id: "s2", name: "Second" },
          ],
        },
      }),
    });
    fireEvent.click(
      await screen.findByRole("button", { name: /confirm all shops open/i }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "1 of 2 shops confirmed. Second: The confirmation outcome is uncertain.",
    );
    expect(verify).toHaveBeenCalledTimes(2);
  });

  it("combines shop and location filters without hiding unfiltered empty shops", async () => {
    const first = records.shops[0];
    const location = first.locations[0];
    setup({
      load: async () => ({
        ok: true,
        records: {
          ...records,
          shops: [
            {
              ...first,
              published: true,
              locations: [
                location,
                {
                  ...location,
                  id: "l2",
                  published: true,
                  cityId: "Concord",
                  type: "bakery",
                  streetLine1: "2 Main St",
                },
              ],
            },
            { ...first, id: "s2", name: "Empty Shop", locations: [] },
          ],
        },
      }),
    });
    expect(await screen.findByText("Empty Shop")).toBeVisible();
    fireEvent.change(screen.getByLabelText("Shop status"), {
      target: { value: "published" },
    });
    expect(screen.queryByText("Empty Shop")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Location status"), {
      target: { value: "published" },
    });
    fireEvent.change(screen.getByLabelText("Location type"), {
      target: { value: "bakery" },
    });
    fireEvent.change(screen.getByLabelText("City"), {
      target: { value: "Concord" },
    });
    const shop = screen.getByRole("article", { name: "Shop Bean There" });
    expect(within(shop).getByText(/2 Main St/)).toBeVisible();
    expect(within(shop).queryByText(/1 Main St/)).not.toBeInTheDocument();
    expect(within(shop).getByText("1", { selector: "span" })).toBeVisible();
    fireEvent.change(screen.getByLabelText("City"), {
      target: { value: "Charlotte" },
    });
    expect(
      screen.queryByRole("article", { name: "Shop Bean There" }),
    ).toBeNull();
    expect(
      screen.getByText("No shops match the selected filters."),
    ).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(screen.getByText("Empty Shop")).toBeVisible();
    expect(screen.getByText(/1 Main St/)).toBeVisible();
  });

  it("keeps a publication warning visible when the updated location no longer matches", async () => {
    const updated = {
      shops: records.shops.map((shop) => ({
        ...shop,
        locations: shop.locations.map((location) => ({
          ...location,
          published: true,
        })),
      })),
    };
    const load = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, records })
      .mockResolvedValueOnce({ ok: true, records: updated });
    setup({
      load,
      updatePublication: async () => ({
        ok: false,
        saved: true,
        message: "Saved, but public update failed.",
      }),
    });
    fireEvent.change(await screen.findByLabelText("Location status"), {
      target: { value: "draft" },
    });
    await expandLocation();
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Saved, but public update failed.",
    );
    expect(
      screen.getByText("No shops match the selected filters."),
    ).toBeVisible();
  });

  it("keeps a selected city visible if records change after a save", async () => {
    const updated = {
      shops: records.shops.map((shop) => ({
        ...shop,
        locations: shop.locations.map((location) => ({
          ...location,
          cityId: "Concord",
        })),
      })),
    };
    const load = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, records })
      .mockResolvedValueOnce({ ok: true, records: updated });
    setup({ load });
    fireEvent.change(await screen.findByLabelText("City"), {
      target: { value: "Charlotte" },
    });
    await expandLocation();
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    await screen.findByText("No shops match the selected filters.");
    expect(screen.getByLabelText("City")).toHaveValue("Charlotte");
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(screen.getByText(/1 Main St/)).toBeVisible();
  });

  it("keeps all shops available when creating a location with a shop filter active", async () => {
    setup({
      load: async () => ({
        ok: true,
        records: {
          ...records,
          shops: [
            records.shops[0],
            {
              ...records.shops[0],
              id: "s2",
              name: "Published Shop",
              published: true,
            },
          ],
        },
      }),
    });
    fireEvent.change(await screen.findByLabelText("Shop status"), {
      target: { value: "draft" },
    });
    expect(screen.queryByText("Published Shop")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "New location" }));
    expect(
      within(screen.getByLabelText("Shop")).getByText("Published Shop"),
    ).toBeInTheDocument();
  });

  it("publishes an unpublished location and reports success", async () => {
    const { updatePublication } = setup();
    await screen.findByText("Bean There");

    await expandLocation();
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));

    await waitFor(() =>
      expect(updatePublication).toHaveBeenCalledWith(
        "s1",
        "l1",
        "publish-location",
      ),
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Location published.",
    );
    expect(screen.getByRole("status")).toHaveClass("ui-message--success");
  });

  it("refreshes publication status after a saved change with a public update failure", async () => {
    const updatedRecords = {
      ...records,
      shops: records.shops.map((shop) => ({
        ...shop,
        published: true,
        locations: shop.locations.map((location) => ({
          ...location,
          published: true,
        })),
      })),
    };
    const load = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, records })
      .mockResolvedValueOnce({ ok: true, records: updatedRecords });
    setup({
      load,
      updatePublication: async () => ({
        ok: false,
        saved: true,
        message:
          "The change was saved, but the public update could not be triggered.",
      }),
    });
    await expandLocation();
    fireEvent.click(await screen.findByRole("button", { name: "Publish" }));
    expect(
      await screen.findByRole("button", { name: "Unpublish" }),
    ).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent(
      "The change was saved, but the public update could not be triggered.",
    );
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("keeps the saved-publication warning if refreshing fails", async () => {
    const load = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, records })
      .mockResolvedValueOnce({
        ok: false,
        message: "Shops could not be loaded.",
      });
    setup({
      load,
      updatePublication: async () => ({
        ok: false,
        saved: true,
        message: "Saved, but public update failed.",
      }),
    });
    await expandLocation();
    fireEvent.click(await screen.findByRole("button", { name: "Publish" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Saved, but public update failed. Shops could not be loaded.",
    );
    expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();
  });

  it("republishes shared shop details", async () => {
    const { updatePublication } = setup({
      load: async () => ({
        ok: true,
        records: {
          ...records,
          shops: records.shops.map((shop) => ({ ...shop, published: true })),
        },
      }),
    });
    await screen.findByText("Bean There");

    fireEvent.click(
      screen.getByRole("button", { name: "Republish shop details" }),
    );

    await waitFor(() =>
      expect(updatePublication).toHaveBeenCalledWith(
        "s1",
        undefined,
        "republish-shop",
      ),
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Shop details republished.",
    );
  });

  it("refreshes shop details after a saved republish with a public update failure", async () => {
    const publishedRecords = {
      ...records,
      shops: records.shops.map((shop) => ({ ...shop, published: true })),
    };
    const load = vi.fn(async () => ({
      ok: true as const,
      records: publishedRecords,
    }));
    setup({
      load,
      updatePublication: async () => ({
        ok: false,
        saved: true,
        message: "Saved, but public update failed.",
      }),
    });
    fireEvent.click(
      await screen.findByRole("button", { name: "Republish shop details" }),
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Saved, but public update failed.",
    );
    expect(screen.getByRole("status")).toHaveClass("ui-message--error");
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("retries photo delivery without republishing shop details", async () => {
    const { updatePublication } = setup({
      load: async () => ({
        ok: true,
        records: {
          ...records,
          shops: records.shops.map((shop) => ({ ...shop, published: true })),
        },
      }),
    });
    await screen.findByText("Bean There");

    fireEvent.click(
      screen.getByRole("button", { name: "Retry photo delivery" }),
    );

    await waitFor(() =>
      expect(updatePublication).toHaveBeenCalledWith(
        "s1",
        undefined,
        "retry-photo-delivery",
      ),
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Photo delivery completed.",
    );
  });

  it("unpublishes a published location", async () => {
    const { updatePublication } = setup({
      load: async () => ({
        ok: true,
        records: {
          ...records,
          shops: records.shops.map((shop) => ({
            ...shop,
            locations: shop.locations.map((location) => ({
              ...location,
              published: true,
            })),
          })),
        },
      }),
    });
    await screen.findByText("Bean There");

    await expandLocation();
    fireEvent.click(screen.getByRole("button", { name: "Unpublish" }));

    await waitFor(() =>
      expect(updatePublication).toHaveBeenCalledWith(
        "s1",
        "l1",
        "unpublish-location",
      ),
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Location unpublished.",
    );
  });

  it("reports publication failures", async () => {
    setup({
      updatePublication: async () => ({
        ok: false,
        message: "Publishing is unavailable.",
      }),
    });
    await screen.findByText("Bean There");

    await expandLocation();
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Publishing is unavailable.",
    );
  });

  it("reports a load failure and retries", async () => {
    const load = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        message: "Shops could not be loaded.",
      })
      .mockResolvedValueOnce({ ok: true, records });
    setup({ load });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Shops could not be loaded.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Bean There")).toBeVisible();
  });

  it("discards unsaved shop edits and selected photos when the modal closes", async () => {
    const uploadPhoto = vi.fn();
    const saveShop = vi.fn();
    render(
      <EditorWorkspace
        load={async () => ({ ok: true, records })}
        saveShop={saveShop}
        saveLocation={vi.fn()}
        updatePublication={vi.fn()}
        uploadPhoto={uploadPhoto}
      />,
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Edit shop Bean There" }),
    );
    const dialog = screen.getByRole("dialog", { name: "Edit shop" });
    fireEvent.change(screen.getByLabelText("Shop name"), {
      target: { value: "Unsaved" },
    });
    fireEvent.change(screen.getByLabelText("Add photo"), {
      target: {
        files: [new File(["photo"], "photo.jpg", { type: "image/jpeg" })],
      },
    });
    vi.spyOn(dialog, "getBoundingClientRect").mockReturnValue({
      left: 100,
      right: 500,
      top: 100,
      bottom: 500,
      width: 400,
      height: 400,
      x: 100,
      y: 100,
      toJSON: () => ({}),
    });
    fireEvent.click(dialog, { clientX: 10, clientY: 10 });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(saveShop).not.toHaveBeenCalled();
    expect(uploadPhoto).not.toHaveBeenCalled();

    fireEvent.click(
      screen.getByRole("button", { name: "Edit shop Bean There" }),
    );
    expect(screen.getByLabelText("Shop name")).toHaveValue("Bean There");
    expect(
      screen.queryByLabelText("Alternative text for photo 1"),
    ).not.toBeInTheDocument();
  });

  it("saves an existing shop through the form", async () => {
    const { saveShop } = setup();
    fireEvent.click(
      await screen.findByRole("button", { name: "Edit shop Bean There" }),
    );
    fireEvent.change(screen.getByLabelText("Shop name"), {
      target: { value: "Bean Here" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));

    await waitFor(() =>
      expect(saveShop).toHaveBeenCalledWith({
        id: "s1",
        name: "Bean Here",
        website: "https://bean.example.test",
        photos: [],
      }),
    );
  });

  it("prevents dismissal during a shop save and keeps errors in the modal", async () => {
    let finish: (outcome: SaveOutcome) => void = () => undefined;
    render(
      <EditorWorkspace
        load={async () => ({ ok: true, records })}
        saveShop={() =>
          new Promise<SaveOutcome>((resolve) => {
            finish = resolve;
          })
        }
        saveLocation={vi.fn()}
        updatePublication={vi.fn()}
      />,
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Edit shop Bean There" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect(
      await screen.findByRole("button", { name: "Saving..." }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Close" })).toBeDisabled();
    const dialog = screen.getByRole("dialog", { name: "Edit shop" });
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(dialog).toBeVisible();
    finish({ ok: false, message: "Could not save." });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not save.",
    );
    expect(screen.getByRole("button", { name: "Close" })).toBeEnabled();
  });

  it("loads a shop's photos into the form and uploads through the editor", async () => {
    const variants = [{ width: 480, height: 320, key: "photos/p1/480.webp" }];
    const withPhotos = {
      ...records,
      shops: [
        {
          ...records.shops[0],
          photos: [{ id: "p1", alt: "Counter", variants }],
        },
      ],
    };
    const saveShop = vi.fn(async () => ({ ok: true }) as SaveOutcome);
    render(
      <EditorWorkspace
        load={async () => ({ ok: true, records: withPhotos })}
        saveShop={saveShop}
        saveLocation={vi.fn()}
        updatePublication={vi.fn()}
        uploadPhoto={vi.fn()}
      />,
    );
    await screen.findByText("Bean There");

    fireEvent.click(
      screen.getByRole("button", { name: "Edit shop Bean There" }),
    );

    expect(screen.getByLabelText("Alternative text for photo 1")).toHaveValue(
      "Counter",
    );
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() =>
      expect(saveShop).toHaveBeenCalledWith({
        id: "s1",
        name: "Bean There",
        website: "https://bean.example.test",
        photos: [{ id: "p1", alt: "Counter", variants }],
      }),
    );
  });

  it("creates a shop, then edits it by id and refreshes the list", async () => {
    const { saveShop, load } = setup({
      saveShop: async () => ({ ok: true, id: "new-1" }),
    });
    await screen.findByText("Bean There");

    fireEvent.click(screen.getByRole("button", { name: "New shop" }));
    fireEvent.change(screen.getByLabelText("Shop name"), {
      target: { value: "Fresh" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await screen.findByText("Draft saved.");
    expect(saveShop).toHaveBeenLastCalledWith({
      name: "Fresh",
      website: "",
      photos: [],
    });
    expect(load).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() =>
      expect(saveShop).toHaveBeenLastCalledWith({
        id: "new-1",
        name: "Fresh",
        website: "",
        photos: [],
      }),
    );
  });

  it("discards location edits when dismissed and restores saved values", async () => {
    const { saveLocation } = setup();
    await expandLocation();
    fireEvent.click(
      await screen.findByRole("button", {
        name: "Edit location 1 Main St (cafe)",
      }),
    );
    const dialog = screen.getByRole("dialog", { name: "Edit location" });
    fireEvent.change(screen.getByLabelText("Street address"), {
      target: { value: "Unsaved address" },
    });
    vi.spyOn(dialog, "getBoundingClientRect").mockReturnValue({
      left: 100,
      right: 500,
      top: 100,
      bottom: 500,
      width: 400,
      height: 400,
      x: 100,
      y: 100,
      toJSON: () => ({}),
    });
    fireEvent.click(dialog, { clientX: 10, clientY: 10 });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(saveLocation).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: "Edit location 1 Main St (cafe)" }),
    );
    expect(screen.getByLabelText("Street address")).toHaveValue("1 Main St");
  });

  it("closes the location modal after saving and confirms the refreshed draft", async () => {
    const updated = {
      shops: records.shops.map((shop) => ({
        ...shop,
        locations: shop.locations.map((location) => ({
          ...location,
          type: "coffee roaster",
        })),
      })),
    };
    const load = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, records })
      .mockResolvedValueOnce({ ok: true, records: updated });
    const { saveLocation } = setup({ load });
    await expandLocation();
    fireEvent.click(
      await screen.findByRole("button", {
        name: "Edit location 1 Main St (cafe)",
      }),
    );
    fireEvent.change(screen.getByLabelText("Type"), {
      target: { value: "coffee roaster" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save location" }));
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Location draft saved.",
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("1 Main St (coffee roaster)")).toBeVisible();
    expect(saveLocation).toHaveBeenCalledWith(
      expect.objectContaining({ id: "l1", type: "coffee roaster" }),
    );
  });

  it("reports a saved location when refreshing the list fails", async () => {
    const load = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, records })
      .mockResolvedValueOnce({
        ok: false,
        message: "Shops could not be loaded.",
      });
    setup({ load });
    await expandLocation();
    fireEvent.click(
      await screen.findByRole("button", {
        name: "Edit location 1 Main St (cafe)",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Save location" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Location draft saved. Shops could not be loaded.",
    );
    expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();
  });

  it("edits a location with its id and creates one without", async () => {
    const { saveLocation } = setup();
    await screen.findByText("Bean There");

    await expandLocation();
    fireEvent.click(
      screen.getByRole("button", { name: "Edit location 1 Main St (cafe)" }),
    );
    expect(screen.getByLabelText("Street address")).toHaveValue("1 Main St");
    fireEvent.click(screen.getByRole("button", { name: "Save location" }));
    await waitFor(() =>
      expect(saveLocation).toHaveBeenLastCalledWith(
        expect.objectContaining({ id: "l1", shopId: "s1" }),
      ),
    );

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    fireEvent.click(screen.getByRole("button", { name: "New location" }));
    expect(screen.getByLabelText("Street address")).toHaveValue("");
    fireEvent.change(screen.getByLabelText("Shop"), {
      target: { value: "s1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save location" }));
    await waitFor(() =>
      expect(saveLocation).toHaveBeenLastCalledWith(
        expect.not.objectContaining({ id: expect.anything() }),
      ),
    );
  });

  it("keeps the location modal open during saving and displays errors", async () => {
    let finish: (outcome: SaveOutcome) => void = () => undefined;
    render(
      <EditorWorkspace
        load={async () => ({ ok: true, records })}
        saveShop={vi.fn()}
        saveLocation={() =>
          new Promise<SaveOutcome>((resolve) => {
            finish = resolve;
          })
        }
        updatePublication={vi.fn()}
      />,
    );
    await expandLocation();
    fireEvent.click(
      await screen.findByRole("button", {
        name: "Edit location 1 Main St (cafe)",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Save location" }));
    expect(
      await screen.findByRole("button", { name: "Saving..." }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Close" })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.getByRole("dialog", { name: "Edit location" })).toBeVisible();
    finish({ ok: false, errors: { latitude: "Latitude is out of range." } });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Latitude is out of range.",
    );
    expect(screen.getByLabelText("Latitude")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getByRole("button", { name: "Close" })).toBeEnabled();
  });

  it("describes locations without a street address by type", async () => {
    setup({
      load: async () => ({
        ok: true,
        records: {
          ...records,
          shops: [
            {
              id: "s2",
              name: "Truck",
              website: "",
              published: false,
              locations: [
                {
                  id: "l2",
                  published: false,
                  cityId: "Charlotte",
                  regionId: "North Carolina",
                  neighborhoodId: null,
                  type: "mobile coffee",
                  streetLine1: "",
                  streetLine2: "",
                  postalCode: "",
                  latitude: "",
                  longitude: "",
                  website: "",
                  hoursInfoUrl: "",
                  regularHours: null,
                },
              ],
            },
          ],
        },
      }),
    });

    await expandLocation("Location mobile coffee");
    expect(
      await screen.findByRole("button", {
        name: "Edit location mobile coffee",
      }),
    ).toBeVisible();
  });

  it("asks for a shop first when none exist", async () => {
    setup({
      load: async () => ({ ok: true, records: { ...records, shops: [] } }),
    });

    expect(await screen.findByText(/No shops yet/)).toBeVisible();
    expect(screen.getByRole("button", { name: "New location" })).toBeDisabled();
  });

  it("shows source candidates and reviews one as a draft", async () => {
    const reviewCandidate = vi.fn(async () => ({ ok: true as const }));
    const loadCandidates = vi.fn(async () => ({
      ok: true as const,
      candidates: [
        {
          id: "candidate-1",
          source: "overture" as const,
          sourceRecordId: "ov-1",
          release: "release-1",
          name: "Candidate Coffee",
          type: null,
          address: null,
          coordinates: null,
          website: null,
          importedAt: "2026-11-19T20:00:00.000Z",
          status: "pending" as const,
          reviewedBy: null,
          reviewedAt: null,
        },
      ],
    }));
    setup({ loadCandidates, reviewCandidate });

    expect(await screen.findByText("Candidate Coffee")).toBeVisible();
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Edited Candidate Coffee" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Review as draft" }));
    await waitFor(() =>
      expect(reviewCandidate).toHaveBeenCalledWith(
        "candidate-1",
        "cafe",
        "Edited Candidate Coffee",
        "",
      ),
    );
    expect(loadCandidates).toHaveBeenCalledTimes(2);
  });

  it("reports candidate loading failures", async () => {
    setup({
      loadCandidates: async () => ({
        ok: false,
        message: "Candidates unavailable.",
      }),
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Candidates unavailable.",
    );
  });

  it("reports candidate review failures", async () => {
    const reviewCandidate = vi.fn(async () => ({
      ok: false as const,
      message: "Candidate review failed.",
    }));
    setup({
      loadCandidates: async () => ({
        ok: true as const,
        candidates: [
          {
            id: "candidate-2",
            source: "overture" as const,
            sourceRecordId: "ov-2",
            release: "release-1",
            name: "Review Failure",
            type: "bakery" as const,
            address: null,
            coordinates: null,
            website: null,
            importedAt: "2026-11-19T20:00:00.000Z",
            status: "pending" as const,
            reviewedBy: null,
            reviewedAt: null,
          },
        ],
      }),
      reviewCandidate,
    });
    expect(await screen.findByText("Review Failure")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Review as draft" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Candidate review failed.",
    );
  });
});
