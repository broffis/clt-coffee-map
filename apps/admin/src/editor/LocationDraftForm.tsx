import { useForm, useStore } from "@tanstack/react-form";
import { useEffect, useId, useState } from "react";
import type { DayHours, RegularHours } from "../domain/hours";
import type { SaveOutcome } from "./draft-request";
import { cityLabel } from "./geography-label";
import type { LocationDraftValues } from "./location-draft-client";
import { RegularHoursForm } from "./RegularHoursForm";

type FieldName = Exclude<
  keyof LocationDraftValues,
  "regularHours" | "clearNeighborhood"
>;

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
    Partial<Record<FieldName | "regularHours" | "form", string>>
  >({});
  const [saved, setSaved] = useState(false);
  // Saved values become the new defaults so re-renders do not reset the form.
  const [defaults, setDefaults] = useState(initialValues);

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
        const { format, ...otherValues } = value;
        const outcome = await save({
          ...otherValues,
          ...(format ? { format } : {}),
          regularHours: normalizeHours(value.regularHours),
          ...(changedCity && neighborhoodId !== null
            ? { clearNeighborhood: true }
            : {}),
        });
        if (outcome.ok) {
          setErrors({});
          setSaved(true);
          setDefaults(value);
          form.reset(value);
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
              <label htmlFor={shared.id}>{label}</label>
              {REQUIRED.includes(name) && <span aria-hidden="true"> *</span>}
              {control === "select" ? (
                <select
                  {...shared}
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
                </select>
              ) : (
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
              )}
              {error !== undefined && (
                <p id={errorId} role="alert">
                  {error}
                </p>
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
          <p role="alert">
            City configuration is unavailable. Configure
            IMPORT_ALLOWED_GEOGRAPHY before changing a city.
          </p>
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
      {errors.form !== undefined && <p role="alert">{errors.form}</p>}
      {formId === undefined && (
        <button type="submit" disabled={submitting}>
          {submitting ? "Saving..." : "Save location"}
        </button>
      )}
      {saved && <p role="status">Location saved.</p>}
    </form>
  );
}
