import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { SaveOutcome } from "../src/editor/draft-request";
import { LocationDraftForm } from "../src/editor/LocationDraftForm";
import type { LocationDraftValues } from "../src/editor/location-draft-client";

const shops = [
  { id: "s1", name: "Bean There" },
  { id: "s2", name: "Roast Co" },
];

function setup(
  outcome: SaveOutcome = { ok: true },
  initialValues?: LocationDraftValues,
) {
  const save = vi.fn(async () => outcome);
  render(
    <LocationDraftForm
      save={save}
      shops={shops}
      initialValues={initialValues}
      geography={{ "North Carolina": ["Charlotte", "Concord"] }}
    />,
  );
  return { save };
}

function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

describe("LocationDraftForm", () => {
  it("announces mobile spot validation errors on the action control", async () => {
    setup({
      ok: false,
      errors: { mobileSpot: "Enter a verification source." },
    });
    type("Mobile spot action", "verify");
    fireEvent.click(screen.getByRole("button", { name: "Save location" }));
    const error = await screen.findByRole("alert");
    expect(error).toHaveTextContent("Enter a verification source.");
    expect(screen.getByLabelText("Mobile spot action")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getByLabelText("Mobile spot action")).toHaveAttribute(
      "aria-describedby",
      error.id,
    );
  });

  it("warns when a visible mobile spot no longer matches the edited coordinates", () => {
    setup(
      { ok: true },
      {
        shopId: "s1",
        type: "mobile coffee",
        format: "mobile",
        regionId: "North Carolina",
        cityId: "Charlotte",
        streetLine1: "",
        streetLine2: "",
        postalCode: "",
        latitude: "35.2",
        longitude: "-80.8",
        website: "",
        hoursInfoUrl: "",
        regularHours: null,
        mobileSpot: {
          visible: true,
          source: "Shop",
          verifiedOn: "2026-01-01",
          verifiedCoordinates: { latitude: 35.2, longitude: -80.8 },
        },
      },
    );
    expect(
      screen.queryByText(/coordinates changed since verification/),
    ).not.toBeInTheDocument();
    type("Latitude", "35.3");
    expect(
      screen.getByText(/coordinates changed since verification/),
    ).toBeVisible();
  });

  it("requires an explicit action to verify or hide a mobile marker", async () => {
    const mobileSpot = {
      visible: true,
      source: "Shop announcement",
      verifiedOn: "2026-01-01",
      verifiedCoordinates: { latitude: 35.2, longitude: -80.8 },
    };
    const { save } = setup(
      { ok: true },
      {
        shopId: "s1",
        type: "mobile coffee",
        format: "mobile",
        regionId: "North Carolina",
        cityId: "Charlotte",
        streetLine1: "",
        streetLine2: "",
        postalCode: "",
        latitude: "35.2",
        longitude: "-80.8",
        website: "",
        hoursInfoUrl: "",
        regularHours: null,
        mobileSpot,
      },
    );
    expect(screen.getByText(/Current marker: visible/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Save location" }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(save).toHaveBeenNthCalledWith(
      1,
      expect.not.objectContaining({ mobileSpotAction: expect.anything() }),
    );
    type("Mobile spot action", "hide");
    fireEvent.click(screen.getByRole("button", { name: "Save location" }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    expect(save).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ mobileSpotAction: { action: "hide" } }),
    );
    type("Mobile spot action", "verify");
    type("Spot verification source", "New announcement");
    type("Spot verified on", "2026-01-01");
    fireEvent.click(screen.getByRole("button", { name: "Save location" }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(3));
    expect(save).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({
        mobileSpotAction: {
          action: "verify",
          source: "New announcement",
          verifiedOn: "2026-01-01",
        },
      }),
    );
  });

  it("edits an existing location format and submits it as a draft change", async () => {
    const { save } = setup(
      { ok: true },
      {
        shopId: "s1",
        type: "cafe",
        format: "mobile",
        regionId: "North Carolina",
        cityId: "Charlotte",
        streetLine1: "",
        streetLine2: "",
        postalCode: "",
        latitude: "",
        longitude: "",
        website: "",
        hoursInfoUrl: "",
        regularHours: null,
      },
    );
    expect(screen.getByLabelText("Location format")).toHaveValue("mobile");
    type("Location format", "brick-and-mortar");
    fireEvent.click(screen.getByRole("button", { name: "Save location" }));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        expect.objectContaining({ format: "brick-and-mortar" }),
      ),
    );
  });

  it("capitalizes city names without state prefixes while saving their IDs", async () => {
    const save = vi.fn(async (_values: LocationDraftValues) => ({
      ok: true as const,
    }));
    render(
      <LocationDraftForm
        save={save}
        shops={shops}
        geography={{
          carolinas: [
            "nc-charlotte",
            "sc-rock-hill",
            "va-south richmond",
            "Concord",
          ],
        }}
        initialValues={{
          shopId: "s1",
          type: "cafe",
          regionId: "carolinas",
          cityId: "nc-legacy",
          streetLine1: "",
          streetLine2: "",
          postalCode: "",
          latitude: "",
          longitude: "",
          website: "",
          hoursInfoUrl: "",
          regularHours: null,
        }}
      />,
    );
    const city = screen.getByLabelText("City");
    expect(
      within(city).getByRole("option", { name: "Legacy (not configured)" }),
    ).toHaveValue("nc-legacy");
    expect(within(city).getByRole("option", { name: "Charlotte" })).toHaveValue(
      "nc-charlotte",
    );
    expect(within(city).getByRole("option", { name: "Rock-Hill" })).toHaveValue(
      "sc-rock-hill",
    );
    expect(
      within(city).getByRole("option", { name: "South Richmond" }),
    ).toHaveValue("va-south richmond");
    expect(within(city).getByRole("option", { name: "Concord" })).toHaveValue(
      "Concord",
    );
    type("City", "sc-rock-hill");
    fireEvent.click(screen.getByRole("button", { name: "Save location" }));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        expect.objectContaining({ cityId: "sc-rock-hill" }),
      ),
    );
  });

  it("allows selecting a configured city and entering verified regular hours", async () => {
    const save = vi.fn(async (_values: LocationDraftValues) => ({
      ok: true as const,
    }));
    render(
      <LocationDraftForm
        save={save}
        shops={shops}
        geography={{ "North Carolina": ["Charlotte", "Concord"] }}
      />,
    );
    type("Shop", "s1");
    type("Region", "North Carolina");
    type("City", "Concord");
    type("Hours time zone", "America/New_York");
    type("Hours source URL", "https://shop.example/hours");
    type("Hours verified on", "2026-01-01");
    expect(
      screen.getByRole("table", { name: "Regular weekly hours" }),
    ).toBeVisible();
    type("Monday opening time 1", "08:00");
    type("Monday closing time 1", "16:00");
    fireEvent.click(
      await screen.findByRole("button", { name: "Save location" }),
    );
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(save.mock.calls[0][0]).toMatchObject({
      regionId: "North Carolina",
      cityId: "Concord",
      regularHours: {
        source: { url: "https://shop.example/hours", verifiedOn: "2026-01-01" },
        days: {
          monday: {
            status: "open",
            periods: [
              { opensAt: "08:00", closesAt: "16:00", closesNextDay: false },
            ],
          },
        },
      },
    });
  });

  it("preserves split overnight hours when editing and supports removing a period", async () => {
    const regularHours: NonNullable<LocationDraftValues["regularHours"]> = {
      timeZone: "America/New_York",
      source: { url: "https://shop.example/hours", verifiedOn: "2026-01-01" },
      days: {
        monday: {
          status: "open",
          periods: [
            { opensAt: "08:00", closesAt: "12:00", closesNextDay: false },
            { opensAt: "20:00", closesAt: "02:00", closesNextDay: true },
          ],
        },
        tuesday: { status: "closed" },
        wednesday: { status: "unknown" },
        thursday: { status: "unknown" },
        friday: { status: "unknown" },
        saturday: { status: "unknown" },
        sunday: { status: "unknown" },
      },
    };
    const { save } = setup(
      { ok: true },
      {
        shopId: "s1",
        type: "cafe",
        regionId: "North Carolina",
        cityId: "Charlotte",
        streetLine1: "",
        streetLine2: "",
        postalCode: "",
        latitude: "",
        longitude: "",
        website: "",
        hoursInfoUrl: "https://shop.example/hours",
        regularHours,
      },
    );
    expect(screen.getByLabelText("Monday closing time 2")).toHaveValue("02:00");
    expect(
      screen.queryByLabelText("Monday closes next day 2"),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Tuesday closed")).toBeChecked();
    expect(screen.getByLabelText("Wednesday closed")).not.toBeChecked();
    expect(screen.getByLabelText("Wednesday opening time 1")).toHaveValue("");
    expect(screen.getByLabelText("Wednesday closing time 1")).toHaveValue("");
    fireEvent.click(
      screen.getByRole("button", { name: "Remove Monday hours 1" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Save location" }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        regularHours: expect.objectContaining({
          days: expect.objectContaining({
            monday: {
              status: "open",
              periods: [
                regularHours.days.monday.status === "open" &&
                  regularHours.days.monday.periods[1],
              ],
            },
          }),
        }),
      }),
    );
  });

  it("requests confirmation before clearing a neighborhood on city change", async () => {
    const save = vi.fn(async (_values: LocationDraftValues) => ({
      ok: true as const,
    }));
    const confirm = vi
      .spyOn(window, "confirm")
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true);
    render(
      <LocationDraftForm
        save={save}
        shops={shops}
        geography={{ NC: ["Charlotte", "Concord"] }}
        neighborhoodId="hood"
        initialValues={{
          shopId: "s1",
          type: "cafe",
          regionId: "NC",
          cityId: "Charlotte",
          streetLine1: "",
          streetLine2: "",
          postalCode: "",
          latitude: "",
          longitude: "",
          website: "",
          hoursInfoUrl: "",
          regularHours: null,
        }}
      />,
    );
    type("City", "Concord");
    fireEvent.click(screen.getByRole("button", { name: "Save location" }));
    expect(save).not.toHaveBeenCalled();
    fireEvent.click(
      await screen.findByRole("button", { name: "Save location" }),
    );
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        expect.objectContaining({ clearNeighborhood: true }),
      ),
    );
    confirm.mockRestore();
  });

  it("treats a blank unchecked day as unknown and a checked day as closed", async () => {
    const { save } = setup();
    type("Hours time zone", "America/New_York");
    type("Hours source URL", "https://shop.example/hours");
    type("Hours verified on", "2026-01-01");
    type("Monday opening time 1", "08:00");
    type("Monday closing time 1", "17:00");
    fireEvent.click(screen.getByLabelText("Monday closed"));
    fireEvent.click(screen.getByLabelText("Monday closed"));
    expect(screen.getByLabelText("Monday opening time 1")).toHaveValue("08:00");
    type("Monday opening time 1", "");
    type("Monday closing time 1", "");
    fireEvent.click(screen.getByLabelText("Tuesday closed"));
    fireEvent.click(screen.getByRole("button", { name: "Save location" }));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        expect.objectContaining({
          regularHours: expect.objectContaining({
            days: expect.objectContaining({
              monday: { status: "unknown" },
              tuesday: { status: "closed" },
            }),
          }),
        }),
      ),
    );
  });

  it("does not render controls for adding split or overnight hours", () => {
    setup();
    expect(screen.queryByLabelText("Add Monday hours")).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText("Monday closes next day 1"),
    ).not.toBeInTheDocument();
  });

  it("places the closed checkbox after each day's hours", () => {
    setup();
    expect(screen.getAllByRole("columnheader", { name: "Open" })).toHaveLength(
      1,
    );
    expect(screen.getAllByRole("columnheader", { name: "Close" })).toHaveLength(
      1,
    );
    const row = screen.getByRole("row", { name: /Monday/ });
    const open = within(row).getByLabelText("Monday opening time 1");
    const closed = within(row).getByLabelText("Monday closed");
    expect(
      open.compareDocumentPosition(closed) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
  it("offers labeled fields including the four location types", () => {
    setup();

    expect(screen.getByLabelText("Shop")).toBeVisible();
    const types = screen.getByLabelText("Type");
    expect(
      Array.from(types.querySelectorAll("option")).map((o) => o.value),
    ).toEqual(["cafe", "bakery", "mobile coffee", "coffee roaster"]);
    for (const label of [
      "Street address",
      "Street address line 2",
      "Postal code",
      "Latitude",
      "Longitude",
      "Location website",
    ]) {
      expect(screen.getByLabelText(label)).toBeVisible();
    }
    expect(screen.getByText("* Required field")).toBeVisible();
    expect(screen.getByLabelText("Shop")).toBeRequired();
    expect(screen.getByLabelText("Type")).toBeRequired();
    expect(screen.getByLabelText("Street address")).not.toBeRequired();
    expect(screen.getByLabelText("Region")).toBeVisible();
    expect(screen.getByLabelText("City")).toBeVisible();
  });

  it("submits the entered values and confirms the saved draft", async () => {
    const { save } = setup();

    type("Shop", "s2");
    type("Type", "bakery");
    type("Street address", "1 Main St");
    type("Latitude", "35.2");
    type("Longitude", "-80.8");
    fireEvent.click(screen.getByRole("button", { name: "Save location" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Location saved.",
    );
    expect(save).toHaveBeenCalledWith({
      shopId: "s2",
      type: "bakery",
      streetLine1: "1 Main St",
      streetLine2: "",
      postalCode: "",
      latitude: "35.2",
      longitude: "-80.8",
      website: "",
      regionId: "",
      cityId: "",
      hoursInfoUrl: "",
      regularHours: null,
    });
  });

  it("prefills when editing", () => {
    setup(
      { ok: true },
      {
        shopId: "s1",
        type: "coffee roaster",
        streetLine1: "9 Oak",
        streetLine2: "",
        postalCode: "28203",
        latitude: "",
        longitude: "",
        website: "",
        regionId: "North Carolina",
        cityId: "Charlotte",
        hoursInfoUrl: "",
        regularHours: null,
      },
    );

    expect(screen.getByLabelText("Shop")).toHaveValue("s1");
    expect(screen.getByLabelText("Type")).toHaveValue("coffee roaster");
    expect(screen.getByLabelText("Street address")).toHaveValue("9 Oak");
  });

  it("links server field errors to their fields", async () => {
    setup({ ok: false, errors: { latitude: "Latitude is out of range." } });

    fireEvent.click(screen.getByRole("button", { name: "Save location" }));

    const alert = await screen.findByText("Latitude is out of range.");
    const field = screen.getByLabelText("Latitude");
    expect(alert).toHaveAttribute("role", "alert");
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(field).toHaveAttribute("aria-describedby", alert.id);
  });

  it("shows form-level failures and warns on unsaved changes", async () => {
    setup({ ok: false, message: "Saving is unavailable right now." });

    type("Street address", "x");
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Save location" }));
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Saving is unavailable right now.",
      ),
    );
  });
});
