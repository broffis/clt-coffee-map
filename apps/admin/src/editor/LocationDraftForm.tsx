import { Message } from "@clt-coffee/ui/message";
import { Select } from "@clt-coffee/ui/select";
import { useForm, useStore } from "@tanstack/react-form";
import { useEffect, useId, useState } from "react";
import type { DayHours, RegularHours } from "../domain/hours";
import type { SaveOutcome } from "./draft-request";
import { cityLabel } from "./geography-label";
import type { LocationDraftValues } from "./location-draft-client";
import { RegularHoursForm } from "./RegularHoursForm";

type FieldName = Exclude<
  keyof LocationDraftValues,
  "regularHours" | "clearNeighborhood" | "mobileSpot" | "mobileSpotAction"
>;

type FormValues = LocationDraftValues & {
  readonly mobileSpotChoice: "none" | "verify" | "hide";
  readonly spotSource: string;
  readonly spotVerifiedOn: string;
};

const REQUIRED: readonly FieldName[] = ["shopId", "type", "regionId", "cityId"];

const TYPES = ["cafe", "bakery", "mobile coffee", "coffee roaster"] as const;

function normalizeHours(hours: RegularHours | null): RegularHours | null {
  if (hours === null) return null;
  const normalizeDay = (day: DayHours): DayHours =>
    day.status === "open" &&
    day.periods.every(
      (period) =>
        period.opensAt === "" &&
        period.closesAt === "" &&
        !period.closesNextDay,
    )
      ? { status: "unknown" }
      : day;
  const days = {
    monday: normalizeDay(hours.days.monday),
    tuesday: normalizeDay(hours.days.tuesday),
    wednesday: normalizeDay(hours.days.wednesday),
    thursday: normalizeDay(hours.days.thursday),
    friday: normalizeDay(hours.days.friday),
    saturday: normalizeDay(hours.days.saturday),
    sunday: normalizeDay(hours.days.sunday),
  };
  if (
    Object.values(days).every((day) => day.status === "unknown") &&
    hours.timeZone === "" &&
    hours.source.url === "" &&
    hours.source.verifiedOn === ""
  )
    return null;
  return { ...hours, days };
}

const EMPTY: LocationDraftValues = {
  shopId: "",
  type: "cafe",
  streetLine1: "",
  streetLine2: "",
  postalCode: "",
  latitude: "",
  longitude: "",
  website: "",
  regionId: "",
  cityId: "",
  hoursInfoUrl: "",
  regularHours: null,
};

export function LocationDraftForm({
  save,
  shops,
  initialValues = EMPTY,
  formId,
  onBusyChange,
  geography = null,
  neighborhoodId = null,
}: {
  readonly save: (values: LocationDraftValues) => Promise<SaveOutcome>;
  readonly shops: readonly { readonly id: string; readonly name: string }[];
  readonly initialValues?: LocationDraftValues;
  readonly formId?: string;
  readonly onBusyChange?: (busy: boolean) => void;
  readonly geography?: Readonly<Record<string, readonly string[]>> | null;
  readonly neighborhoodId?: string | null;
}) {
  const prefix = useId();
  const [errors, setErrors] = useState<
    Partial<Record<FieldName | "regularHours" | "mobileSpot" | "form", string>>
  >({});
  const [saved, setSaved] = useState(false);
  const [currentSpot, setCurrentSpot] = useState(
    initialValues.mobileSpot ?? null,
  );
  // Saved values become the new defaults so re-renders do not reset the form.
  const [defaults, setDefaults] = useState<FormValues>({
    ...initialValues,
    mobileSpotChoice: "none",
    spotSource: "",
    spotVerifiedOn: "",
  });

  const form = useForm({
    defaultValues: defaults,
    onSubmit: async ({ value }) => {
      setSaved(false);
      const changedCity =
        value.regionId !== defaults.regionId ||
        value.cityId !== defaults.cityId;
      if (
        changedCity &&
        neighborhoodId !== null &&
        !window.confirm(
          "Changing the city will clear this location's neighborhood. Continue?",
        )
      )
        return;
      onBusyChange?.(true);
      try {
        const {
          format,
          mobileSpot: _mobileSpot,
          mobileSpotAction: _mobileSpotAction,
          mobileSpotChoice,
          spotSource,
          spotVerifiedOn,
          ...otherValues
        } = value;
        const outcome = await save({
          ...otherValues,
          ...(format ? { format } : {}),
          ...(mobileSpotChoice === "verify"
            ? {
                mobileSpotAction: {
                  action: "verify" as const,
                  source: spotSource,
                  verifiedOn: spotVerifiedOn,
                },
              }
            : mobileSpotChoice === "hide"
              ? { mobileSpotAction: { action: "hide" as const } }
              : {}),
          regularHours: normalizeHours(value.regularHours),
          ...(changedCity && neighborhoodId !== null
            ? { clearNeighborhood: true }
            : {}),
        });
        if (outcome.ok) {
          setErrors({});
          setSaved(true);
          if (mobileSpotChoice === "hide") {
            setCurrentSpot((spot) =>
              spot === null ? null : { ...spot, visible: false },
            );
          } else if (mobileSpotChoice === "verify") {
            setCurrentSpot({
              visible: true,
              source: spotSource.trim(),
              verifiedOn: spotVerifiedOn,
              verifiedCoordinates: {
                latitude: Number(value.latitude),
                longitude: Number(value.longitude),
              },
            });
          }
          const next = {
            ...value,
            mobileSpotChoice: "none" as const,
            spotSource: "",
            spotVerifiedOn: "",
          };
          setDefaults(next);
          form.reset(next);
          return;
        }
        setErrors({
          ...outcome.errors,
          ...(outcome.message === undefined ? {} : { form: outcome.message }),
        });
      } catch (error) {
        console.error("Location draft save failed", error);
        setErrors({
          form: "The save outcome is uncertain. Check the draft before retrying.",
        });
      } finally {
        onBusyChange?.(false);
      }
    },
  });
  const dirty = useStore(form.store, (state) => state.isDirty);
  const submitting = useStore(form.store, (state) => state.isSubmitting);
  const regionId = useStore(form.store, (state) => state.values.regionId);
  const cityId = useStore(form.store, (state) => state.values.cityId);
  const latitude = useStore(form.store, (state) => state.values.latitude);
  const longitude = useStore(form.store, (state) => state.values.longitude);

  useEffect(() => {
    if (!dirty) {
      return;
    }
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function field(
    name: FieldName,
    label: string,
    control: "input" | "select" = "input",
    options: readonly {
      value: string;
      label: string;
      disabled?: boolean;
    }[] = [],
  ) {
    const errorId = `${prefix}-${name}-error`;
    const error = errors[name];
    return (
      <form.Field name={name}>
        {(api) => {
          const shared = {
            id: `${prefix}-${name}`,
            name,
            value: api.state.value ?? "",
            "aria-invalid": error === undefined ? undefined : (true as const),
            "aria-describedby": error === undefined ? undefined : errorId,
            "aria-required": REQUIRED.includes(name)
              ? (true as const)
              : undefined,
          };
          const change = (value: string) => {
            setSaved(false);
            api.handleChange(value);
            if (name === "regionId") form.setFieldValue("cityId", "");
          };
          return (
            <div>
              {control === "select" ? (
                <Select
                  {...shared}
                  label={label}
                  aria-describedby={undefined}
                  error={error}
                  errorRole="alert"
                  onChange={(event) => change(event.target.value)}
                >
                  {options.map((option) => (
                    <option
                      key={option.value}
                      value={option.value}
                      disabled={option.disabled}
                    >
                      {option.label}
                    </option>
                  ))}
                </Select>
              ) : (
                <>
                  <label htmlFor={shared.id}>{label}</label>
                  {REQUIRED.includes(name) && (
                    <span className="ui-required-marker" aria-hidden="true">
                      *
                    </span>
                  )}
                  <input
                    {...shared}
                    type={
                      name === "website" || name === "hoursInfoUrl"
                        ? "url"
                        : "text"
                    }
                    inputMode={
                      name === "latitude" || name === "longitude"
                        ? "decimal"
                        : undefined
                    }
                    onChange={(event) => change(event.target.value)}
                  />
                  {error !== undefined && (
                    <Message id={errorId} role="alert" tone="error">
                      {error}
                    </Message>
                  )}
                </>
              )}
            </div>
          );
        }}
      </form.Field>
    );
  }

  return (
    <form
      id={formId}
      className="location-draft-form"
      aria-label="Location draft"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <fieldset disabled={submitting}>
        <p>* Required field</p>
        {field("shopId", "Shop", "select", [
          { value: "", label: "Select a shop" },
          ...shops.map((shop) => ({ value: shop.id, label: shop.name })),
        ])}
        {field(
          "type",
          "Type",
          "select",
          TYPES.map((type) => ({ value: type, label: type })),
        )}
        {field("format", "Location format", "select", [
          {
            value: "",
            label: "Not classified",
            disabled: Boolean(defaults.format),
          },
          { value: "brick-and-mortar", label: "Brick-and-Mortar" },
          { value: "mobile", label: "Mobile" },
        ])}
        {geography === null && (
          <Message role="alert" tone="error">
            City configuration is unavailable. Configure
            IMPORT_ALLOWED_GEOGRAPHY before changing a city.
          </Message>
        )}
        {field("regionId", "Region", "select", [
          { value: "", label: "Select a region" },
          ...(regionId !== "" && geography?.[regionId] === undefined
            ? [{ value: regionId, label: `${regionId} (not configured)` }]
            : []),
          ...Object.keys(geography ?? {}).map((region) => ({
            value: region,
            label: region,
          })),
        ])}
        {field("cityId", "City", "select", [
          { value: "", label: "Select a city" },
          ...(cityId !== "" && !geography?.[regionId]?.includes(cityId)
            ? [
                {
                  value: cityId,
                  label: `${cityLabel(cityId)} (not configured)`,
                },
              ]
            : []),
          ...(geography?.[regionId] ?? []).map((city) => ({
            value: city,
            label: cityLabel(city),
          })),
        ])}
        {field("streetLine1", "Street address")}
        {field("streetLine2", "Street address line 2")}
        {field("postalCode", "Postal code")}
        {field("latitude", "Latitude")}
        {field("longitude", "Longitude")}
        <fieldset>
          <legend>Mobile spot marker</legend>
          <p>
            {currentSpot === null
              ? "No verified mobile spot."
              : `Current marker: ${currentSpot.visible ? "visible" : "hidden"} in the draft; verified ${currentSpot.verifiedOn} from ${currentSpot.source} at ${currentSpot.verifiedCoordinates.latitude}, ${currentSpot.verifiedCoordinates.longitude}.`}
          </p>
          {currentSpot?.visible &&
            (latitude.trim() === "" ||
              longitude.trim() === "" ||
              Number(latitude) !== currentSpot.verifiedCoordinates.latitude ||
              Number(longitude) !==
                currentSpot.verifiedCoordinates.longitude) && (
              <p role="status">
                The coordinates changed since verification. Verify the new spot
                or hide the marker before publishing.
              </p>
            )}
          <p>
            Verify the business will be at these coordinates before showing a
            marker. Changes require separate publication.
          </p>
          <form.Field name="mobileSpotChoice">
            {(api) => (
              <label>
                Mobile spot action
                <select
                  value={api.state.value}
                  aria-invalid={
                    errors.mobileSpot === undefined ? undefined : true
                  }
                  aria-describedby={
                    errors.mobileSpot === undefined
                      ? undefined
                      : `${prefix}-mobile-spot-error`
                  }
                  onChange={(event) => {
                    const choice = event.target.value;
                    if (
                      choice === "none" ||
                      choice === "verify" ||
                      choice === "hide"
                    ) {
                      setSaved(false);
                      api.handleChange(choice);
                    }
                  }}
                >
                  <option value="none">No change</option>
                  <option value="verify">Verify and show marker</option>
                  <option value="hide" disabled={currentSpot === null}>
                    Hide marker
                  </option>
                </select>
              </label>
            )}
          </form.Field>
          <form.Subscribe selector={(state) => state.values.mobileSpotChoice}>
            {(choice) =>
              choice === "verify" && (
                <>
                  <form.Field name="spotSource">
                    {(api) => (
                      <label>
                        Spot verification source
                        <input
                          value={api.state.value}
                          onChange={(event) =>
                            api.handleChange(event.target.value)
                          }
                        />
                      </label>
                    )}
                  </form.Field>
                  <form.Field name="spotVerifiedOn">
                    {(api) => (
                      <label>
                        Spot verified on
                        <input
                          type="date"
                          value={api.state.value}
                          onChange={(event) =>
                            api.handleChange(event.target.value)
                          }
                        />
                      </label>
                    )}
                  </form.Field>
                </>
              )
            }
          </form.Subscribe>
          {errors.mobileSpot !== undefined && (
            <Message
              id={`${prefix}-mobile-spot-error`}
              role="alert"
              tone="error"
            >
              {errors.mobileSpot}
            </Message>
          )}
        </fieldset>
        {field("website", "Location website")}
        {field("hoursInfoUrl", "Hours information URL")}
        <form.Field name="regularHours">
          {(api) => (
            <RegularHoursForm
              value={api.state.value}
              onChange={(value) => {
                setSaved(false);
                api.handleChange(value);
              }}
              error={errors.regularHours}
            />
          )}
        </form.Field>
      </fieldset>
      {errors.form !== undefined && (
        <Message role="alert" tone="error">
          {errors.form}
        </Message>
      )}
      {formId === undefined && (
        <button type="submit" disabled={submitting}>
          {submitting ? "Saving..." : "Save location"}
        </button>
      )}
      {saved && (
        <Message role="status" tone="success">
          Location saved.
        </Message>
      )}
    </form>
  );
}
