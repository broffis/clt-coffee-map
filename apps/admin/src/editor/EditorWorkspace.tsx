import { Button } from "@clt-coffee/ui/button";
import { FilterGroup } from "@clt-coffee/ui/filter-group";
import { Link } from "@clt-coffee/ui/link";
import { Message } from "@clt-coffee/ui/message";
import { useCallback, useEffect, useId, useState } from "react";
import { Modal } from "../components/Modal";
import type { RegularHours } from "../domain/hours";
import { BulkPublication } from "./BulkPublication";
import type { BulkRequest } from "./bulk-publication-client";
import type { CandidateLoadOutcome, CandidateRecord } from "./candidate-client";
import type { SaveOutcome } from "./draft-request";
import type {
  EditorLocationRecord,
  EditorRecords,
  EditorShopRecord,
  LoadOutcome,
} from "./editor-records-client";
import { cityLabel } from "./geography-label";
import { LocationDraftForm } from "./LocationDraftForm";
import type { LocationDraftValues } from "./location-draft-client";
import type { PhotoUploadOutcome } from "./photo-upload-client";
import type {
  PublicationAction,
  PublicationOutcome,
} from "./publication-client";
import { ShopDraftForm, type ShopDraftValues } from "./ShopDraftForm";
import type {
  VerificationEvent,
  VerificationInput,
  VerificationOutcome,
} from "./verification-client";

type Selection =
  | {
      readonly kind: "shop";
      readonly formKey: number;
      readonly id?: string;
      readonly initial?: ShopDraftValues;
    }
  | {
      readonly kind: "location";
      readonly formKey: number;
      readonly id?: string;
      readonly initial?: LocationDraftValues;
      readonly neighborhoodId?: string | null;
    };

type State =
  | { readonly status: "loading" }
  | { readonly status: "failed"; readonly message: string }
  | { readonly status: "ready"; readonly records: EditorRecords };

function localDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function describeLocation(location: EditorLocationRecord): string {
  return location.streetLine1 === ""
    ? location.type
    : `${location.streetLine1} (${location.type})`;
}

function shopVisibility(
  shop: EditorShopRecord,
): "draft" | "hidden" | "published" {
  if (!shop.published) return "draft";
  return shop.locations.some((location) => location.published)
    ? "published"
    : "hidden";
}

function locationCityLine(location: EditorLocationRecord): string {
  const state = /^([a-z]{2})-/i.exec(location.cityId)?.[1]?.toUpperCase();
  const city = cityLabel(location.cityId);
  const cityAndState = [city, state].filter(Boolean).join(", ");
  return [cityAndState, location.postalCode].filter(Boolean).join(" ");
}

function LocationHours({ hours }: { readonly hours: RegularHours | null }) {
  if (hours === null) return <p>Hours unknown.</p>;
  const days = [
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
    "sunday",
  ] as const;
  return (
    <>
      <p>Regular hours ({hours.timeZone})</p>
      <ul className="location-card__hours">
        {days.map((day) => {
          const value = hours.days[day];
          return (
            <li key={day}>
              {day.charAt(0).toUpperCase() + day.slice(1)}:{" "}
              {value.status === "open"
                ? value.periods
                    .map(
                      (period) =>
                        `${period.opensAt}–${period.closesAt}${period.closesNextDay ? " (next day)" : ""}`,
                    )
                    .join(", ")
                : value.status === "closed"
                  ? "Closed"
                  : "Unknown"}
            </li>
          );
        })}
      </ul>
      <p>
        Hours verified: {hours.source.verifiedOn}. Regular hours may differ on
        holidays.
      </p>
    </>
  );
}

export function EditorWorkspace({
  load,
  saveShop,
  saveLocation,
  updatePublication,
  loadCandidates,
  reviewCandidate,
  uploadPhoto,
  verify,
  loadHistory,
  bulkPublication,
}: {
  readonly load: () => Promise<LoadOutcome>;
  readonly saveShop: (
    values: ShopDraftValues & { readonly id?: string },
  ) => Promise<SaveOutcome>;
  readonly saveLocation: (
    values: LocationDraftValues & { readonly id?: string },
  ) => Promise<SaveOutcome>;
  readonly updatePublication: (
    shopId: string,
    locationId: string | undefined,
    action: PublicationAction,
  ) => Promise<PublicationOutcome>;
  readonly uploadPhoto?: (file: File) => Promise<PhotoUploadOutcome>;
  readonly verify?: (input: VerificationInput) => Promise<VerificationOutcome>;
  readonly loadHistory?: () => Promise<
    | { readonly ok: true; readonly events: readonly VerificationEvent[] }
    | { readonly ok: false; readonly message: string }
  >;
  readonly bulkPublication?: BulkRequest;
  readonly loadCandidates?: () => Promise<CandidateLoadOutcome>;
  readonly reviewCandidate?: (
    candidateId: string,
    type: string,
    name?: string,
    website?: string,
  ) => Promise<SaveOutcome>;
}) {
  const [state, setState] = useState<State>({ status: "loading" });
  const shopFormId = useId();
  const locationFormId = useId();
  const [selection, setSelection] = useState<Selection | null>(null);
  const [formCount, setFormCount] = useState(0);
  const [shopSaving, setShopSaving] = useState(false);
  const [locationSaving, setLocationSaving] = useState(false);
  const [locationSaveMessage, setLocationSaveMessage] = useState("");
  const [verificationDate, setVerificationDate] = useState(localDate);
  const [verificationBusy, setVerificationBusy] = useState(false);
  const [verificationMessage, setVerificationMessage] = useState<{
    readonly ok: boolean;
    readonly text: string;
  } | null>(null);
  const [verificationHistory, setVerificationHistory] = useState<
    readonly VerificationEvent[] | null
  >(null);
  const [shopStatus, setShopStatus] = useState("");
  const [locationStatus, setLocationStatus] = useState("");
  const [locationType, setLocationType] = useState("");
  const [city, setCity] = useState("");
  const [publicationState, setPublicationState] = useState<{
    readonly id: string;
    readonly busy: boolean;
    readonly message?: string;
    readonly ok?: boolean;
  } | null>(null);
  const [shopPublicationState, setShopPublicationState] = useState<{
    readonly id: string;
    readonly busy: boolean;
    readonly message?: string;
    readonly ok?: boolean;
  } | null>(null);
  const [candidateState, setCandidateState] = useState<
    | { readonly status: "unavailable"; readonly message: string }
    | {
        readonly status: "ready";
        readonly candidates: readonly CandidateRecord[];
      }
    | null
  >(null);
  const [candidateTypes, setCandidateTypes] = useState<Record<string, string>>(
    {},
  );
  const [candidateNames, setCandidateNames] = useState<Record<string, string>>(
    {},
  );
  const [candidateWebsites, setCandidateWebsites] = useState<
    Record<string, string>
  >({});
  const [reviewingCandidate, setReviewingCandidate] = useState<string | null>(
    null,
  );

  const refresh = useCallback(
    async (failureContext?: string) => {
      const outcome = await load();
      setState(
        outcome.ok
          ? { status: "ready", records: outcome.records }
          : {
              status: "failed",
              message:
                failureContext === undefined
                  ? outcome.message
                  : `${failureContext} ${outcome.message}`,
            },
      );
    },
    [load],
  );

  useEffect(() => {
    void refresh();
    if (loadCandidates !== undefined) {
      void (async () => {
        const outcome = await loadCandidates();
        setCandidateState(
          outcome.ok
            ? { status: "ready", candidates: outcome.candidates }
            : { status: "unavailable", message: outcome.message },
        );
      })();
    }
  }, [loadCandidates, refresh]);

  async function review(candidate: CandidateRecord): Promise<void> {
    if (reviewCandidate === undefined) {
      return;
    }
    const type = candidateTypes[candidate.id] ?? candidate.type ?? "cafe";
    const name = candidateNames[candidate.id] ?? candidate.name;
    const website = candidateWebsites[candidate.id] ?? candidate.website ?? "";
    setReviewingCandidate(candidate.id);
    const outcome = await reviewCandidate(candidate.id, type, name, website);
    setReviewingCandidate(null);
    if (!outcome.ok) {
      setCandidateState({
        status: "unavailable",
        message: outcome.message ?? "Candidate could not be reviewed.",
      });
      return;
    }
    await refresh();
    const candidates = await loadCandidates?.();
    if (candidates?.ok) {
      setCandidateState({ status: "ready", candidates: candidates.candidates });
    }
  }

  function open(
    next:
      | Omit<Extract<Selection, { kind: "shop" }>, "formKey">
      | Omit<Extract<Selection, { kind: "location" }>, "formKey">,
  ) {
    setLocationSaveMessage("");
    setFormCount((count) => count + 1);
    setSelection({ ...next, formKey: formCount + 1 } as Selection);
  }

  async function persistShop(values: ShopDraftValues) {
    const outcome = await saveShop({ ...values, id: selection?.id });
    return afterSave(outcome);
  }

  async function persistLocation(values: LocationDraftValues) {
    const outcome = await saveLocation({ ...values, id: selection?.id });
    if (outcome.ok) {
      await refresh("Location draft saved.");
      setSelection(null);
      setLocationSaveMessage("Location draft saved.");
    }
    return outcome;
  }

  // Later saves of a record created here must update it, not create another.
  async function afterSave(outcome: SaveOutcome): Promise<SaveOutcome> {
    if (outcome.ok) {
      const id = outcome.id;
      if (id !== undefined) {
        setSelection((current) =>
          current === null ? current : ({ ...current, id } as Selection),
        );
      }
      await refresh();
    }
    return outcome;
  }

  async function changePublication(
    shopId: string,
    locationId: string,
    action: PublicationAction,
  ): Promise<void> {
    setLocationSaveMessage("");
    setPublicationState({ id: locationId, busy: true });
    const outcome = await updatePublication(shopId, locationId, action);
    if (outcome.ok || outcome.saved) {
      await refresh(
        outcome.ok
          ? action === "publish-location"
            ? "Location published."
            : "Location unpublished."
          : outcome.message,
      );
    }
    setPublicationState({
      id: locationId,
      busy: false,
      ok: outcome.ok,
      message: outcome.ok
        ? action === "publish-location"
          ? "Location published."
          : "Location unpublished."
        : outcome.message,
    });
  }

  async function republishShop(shopId: string): Promise<void> {
    setLocationSaveMessage("");
    setShopPublicationState({ id: shopId, busy: true });
    const outcome = await updatePublication(
      shopId,
      undefined,
      "republish-shop",
    );
    if (outcome.ok || outcome.saved) {
      await refresh(outcome.ok ? "Shop details republished." : outcome.message);
    }
    setShopPublicationState({
      id: shopId,
      busy: false,
      ok: outcome.ok,
      message: outcome.ok ? "Shop details republished." : outcome.message,
    });
  }

  async function retryPhotoDelivery(shopId: string): Promise<void> {
    setLocationSaveMessage("");
    setShopPublicationState({ id: shopId, busy: true });
    const outcome = await updatePublication(
      shopId,
      undefined,
      "retry-photo-delivery",
    );
    setShopPublicationState({
      id: shopId,
      busy: false,
      ok: outcome.ok,
      message: outcome.ok ? "Photo delivery completed." : outcome.message,
    });
  }

  if (state.status === "loading") {
    return <p role="status">Loading shops...</p>;
  }
  if (state.status === "failed") {
    return (
      <div>
        <Message role="alert" tone="error">
          {state.message}
        </Message>
        <button
          type="button"
          onClick={() => {
            setState({ status: "loading" });
            void refresh();
          }}
        >
          Try again
        </button>
      </div>
    );
  }

  const { shops } = state.records;
  async function showHistory(): Promise<void> {
    if (loadHistory === undefined) return;
    setVerificationMessage(null);
    setVerificationBusy(true);
    try {
      const result = await loadHistory();
      if (result.ok) setVerificationHistory(result.events);
      else setVerificationMessage({ ok: false, text: result.message });
    } catch (error) {
      console.error("Could not load confirmation history", error);
      setVerificationMessage({
        ok: false,
        text: "Confirmation history could not be loaded.",
      });
    } finally {
      setVerificationBusy(false);
    }
  }
  async function confirmShopsOpen(): Promise<void> {
    if (
      verify === undefined ||
      !window.confirm(
        `Confirm all ${shops.length} loaded shops were open on ${verificationDate} based on your personal knowledge? This includes shops hidden by filters.`,
      )
    )
      return;
    setVerificationMessage(null);
    setVerificationBusy(true);
    let completed = 0;
    try {
      for (const shop of shops) {
        const outcome = await verify({
          kind: "shop-open",
          id: shop.id,
          name: shop.name,
          verifiedOn: verificationDate,
        });
        if (!outcome.ok) {
          setVerificationMessage({
            ok: false,
            text: `${completed} of ${shops.length} shops confirmed. ${shop.name}: ${outcome.message}`,
          });
          return;
        }
        completed += 1;
      }
      setVerificationMessage({
        ok: true,
        text: `${completed} of ${shops.length} shops confirmed open.`,
      });
    } catch (error) {
      console.error("Shop verification failed", error);
      setVerificationMessage({
        ok: false,
        text: `${completed} of ${shops.length} shops confirmed. The next outcome is uncertain; check confirmation history before retrying.`,
      });
    } finally {
      setVerificationBusy(false);
    }
  }

  async function confirmLocation(
    shopId: string,
    shopName: string,
    location: EditorLocationRecord,
  ): Promise<void> {
    if (
      verify === undefined ||
      location.streetLine1 === "" ||
      location.latitude === "" ||
      location.longitude === ""
    )
      return;
    const latitude = Number(location.latitude);
    const longitude = Number(location.longitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;
    const address = {
      streetLine1: location.streetLine1,
      streetLine2: location.streetLine2 || null,
      postalCode: location.postalCode || null,
    };
    if (
      !window.confirm(
        `Confirm from personal knowledge on ${verificationDate}:\n${shopName}\n${[address.streetLine1, address.streetLine2, location.cityId, address.postalCode].filter(Boolean).join(", ")}\n${latitude}, ${longitude}`,
      )
    )
      return;
    setVerificationMessage(null);
    setVerificationBusy(true);
    try {
      const outcome = await verify({
        kind: "location",
        id: location.id,
        shopId,
        cityId: location.cityId,
        verifiedOn: verificationDate,
        address,
        coordinates: { latitude, longitude },
      });
      setVerificationMessage(
        outcome.ok
          ? {
              ok: true,
              text: `Address and coordinates confirmed for ${location.streetLine1}.`,
            }
          : { ok: false, text: outcome.message },
      );
    } catch (error) {
      console.error("Location verification failed", error);
      setVerificationMessage({
        ok: false,
        text: "The confirmation outcome is uncertain; check confirmation history before retrying.",
      });
    } finally {
      setVerificationBusy(false);
    }
  }
  const locations = shops.flatMap((shop) => shop.locations);
  const cities = [
    ...new Set([...locations.map((location) => location.cityId), city]),
  ]
    .filter((value) => value !== "")
    .sort((left, right) => left.localeCompare(right));
  const types = [
    ...new Set([...locations.map((location) => location.type), locationType]),
  ]
    .filter((value) => value !== "")
    .sort((left, right) => left.localeCompare(right));
  const locationFiltersActive =
    locationStatus !== "" || locationType !== "" || city !== "";
  const filteredShops = shops.flatMap((shop) => {
    const visibility = shopVisibility(shop);
    if (shopStatus !== "" && shopStatus !== visibility) {
      return [];
    }
    const matchingLocations = shop.locations.filter(
      (location) =>
        (locationStatus === "" ||
          location.published === (locationStatus === "published")) &&
        (locationType === "" || location.type === locationType) &&
        (city === "" || location.cityId === city),
    );
    return locationFiltersActive && matchingLocations.length === 0
      ? []
      : [{ ...shop, locations: matchingLocations, visibility }];
  });
  const locationMessageHidden =
    publicationState?.message !== undefined &&
    !filteredShops.some((shop) =>
      shop.locations.some((location) => location.id === publicationState.id),
    );
  const shopMessageHidden =
    shopPublicationState?.message !== undefined &&
    !filteredShops.some((shop) => shop.id === shopPublicationState.id);
  return (
    <div>
      <div className="editor-create-actions">
        <button type="button" onClick={() => open({ kind: "shop" })}>
          New shop
        </button>
        <button
          type="button"
          disabled={shops.length === 0}
          onClick={() => open({ kind: "location" })}
        >
          New location
        </button>
      </div>
      {locationSaveMessage !== "" && (
        <Message role="status" tone="success">
          {locationSaveMessage}
        </Message>
      )}
      {bulkPublication !== undefined && (
        <BulkPublication request={bulkPublication} refresh={refresh} />
      )}
      {verify !== undefined && shops.length > 0 && (
        <div>
          <div className="confirmation-controls">
            <label>
              Confirmation date
              <input
                type="date"
                value={verificationDate}
                max={localDate()}
                onChange={(event) => setVerificationDate(event.target.value)}
              />
            </label>
            <button
              type="button"
              disabled={verificationBusy || verificationDate === ""}
              onClick={() => void confirmShopsOpen()}
            >
              {verificationBusy
                ? "Recording confirmations..."
                : "Confirm all shops open"}
            </button>
          </div>
          <p>
            Records your personal confirmation for every loaded shop, including
            those hidden by filters.
          </p>
        </div>
      )}
      {loadHistory !== undefined && (
        <div>
          <button
            type="button"
            disabled={verificationBusy}
            onClick={() => void showHistory()}
          >
            View confirmation history
          </button>
          {verificationHistory !== null && (
            <section aria-label="Recent confirmations">
              <p>
                These are the most recent 200 recorded snapshots; records may
                have changed since confirmation.
              </p>
              {verificationHistory.length === 0 ? (
                <p>No confirmations recorded.</p>
              ) : (
                <ul>
                  {verificationHistory.map((event) => (
                    <li key={event._id}>
                      {event.kind === "shop-open"
                        ? `${event.name}: shop open`
                        : `${[event.address.streetLine1, event.address.streetLine2, event.cityId, event.address.postalCode].filter(Boolean).join(", ")}: ${event.coordinates.latitude}, ${event.coordinates.longitude} (location ${event.locationId}, shop ${event.shopId})`}
                      {" — "}
                      {event.verifiedOn}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      )}
      {verificationMessage !== null && (
        <Message
          role={verificationMessage.ok ? "status" : "alert"}
          tone={verificationMessage.ok ? "success" : "error"}
        >
          {verificationMessage.text}
        </Message>
      )}
      {candidateState?.status === "unavailable" && (
        <Message role="alert" tone="error">
          {candidateState.message}
        </Message>
      )}
      {candidateState?.status === "ready" &&
        candidateState.candidates.length > 0 && (
          <section aria-labelledby="candidate-heading">
            <h2 id="candidate-heading">Source candidates</h2>
            <p>
              Review candidates into unpublished drafts. They never become
              public automatically.
            </p>
            <ul aria-label="Source candidates">
              {candidateState.candidates.map((candidate) => {
                const type =
                  candidateTypes[candidate.id] ?? candidate.type ?? "cafe";
                return (
                  <li key={candidate.id}>
                    <strong>{candidate.name}</strong>{" "}
                    <span>
                      ({candidate.sourceRecordId}, {candidate.release})
                    </span>
                    <label>
                      Name
                      <input
                        value={candidateNames[candidate.id] ?? candidate.name}
                        onChange={(event) =>
                          setCandidateNames((current) => ({
                            ...current,
                            [candidate.id]: event.target.value,
                          }))
                        }
                      />
                    </label>
                    <label>
                      Website
                      <input
                        value={
                          candidateWebsites[candidate.id] ??
                          candidate.website ??
                          ""
                        }
                        onChange={(event) =>
                          setCandidateWebsites((current) => ({
                            ...current,
                            [candidate.id]: event.target.value,
                          }))
                        }
                      />
                    </label>
                    <label>
                      Type
                      <select
                        value={type}
                        onChange={(event) =>
                          setCandidateTypes((current) => ({
                            ...current,
                            [candidate.id]: event.target.value,
                          }))
                        }
                      >
                        {[
                          "cafe",
                          "bakery",
                          "mobile coffee",
                          "coffee roaster",
                        ].map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      disabled={reviewingCandidate === candidate.id}
                      onClick={() => void review(candidate)}
                    >
                      {reviewingCandidate === candidate.id
                        ? "Reviewing..."
                        : "Review as draft"}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      {shops.length > 0 && (
        <FilterGroup as="fieldset" className="editor-filters">
          <legend>Filter shops and locations</legend>
          <label>
            Shop status
            <select
              value={shopStatus}
              onChange={(event) => setShopStatus(event.target.value)}
            >
              <option value="">All statuses</option>
              <option value="published">Published</option>
              <option value="hidden">Not publicly visible</option>
              <option value="draft">Draft</option>
            </select>
          </label>
          <label>
            Location status
            <select
              value={locationStatus}
              onChange={(event) => setLocationStatus(event.target.value)}
            >
              <option value="">All statuses</option>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
            </select>
          </label>
          <label>
            Location type
            <select
              value={locationType}
              onChange={(event) => setLocationType(event.target.value)}
            >
              <option value="">All types</option>
              {types.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </label>
          <label>
            City
            <select
              value={city}
              onChange={(event) => setCity(event.target.value)}
            >
              <option value="">All cities</option>
              {cities.map((cityId) => (
                <option key={cityId} value={cityId}>
                  {cityId}
                </option>
              ))}
            </select>
          </label>
          <Button
            type="button"
            onClick={() => {
              setShopStatus("");
              setLocationStatus("");
              setLocationType("");
              setCity("");
            }}
          >
            Clear filters
          </Button>
        </FilterGroup>
      )}
      {locationMessageHidden && (
        <Message role="status" tone={publicationState.ok ? "success" : "error"}>
          {publicationState.message}
        </Message>
      )}
      {shopMessageHidden && (
        <Message
          role="status"
          tone={shopPublicationState.ok ? "success" : "error"}
        >
          {shopPublicationState.message}
        </Message>
      )}
      <p>
        Shop visibility reflects saved snapshots; public updates may be pending.
      </p>
      {shops.length === 0 ? (
        <p>No shops yet. Create a shop before adding locations.</p>
      ) : filteredShops.length === 0 ? (
        <p>No shops match the selected filters.</p>
      ) : (
        <ul className="shop-grid" aria-label="Shops">
          {filteredShops.map((shop) => (
            <li key={shop.id}>
              <article className="shop-card" aria-label={`Shop ${shop.name}`}>
                <div className="shop-card__header">
                  <div>
                    <h3 className="shop-card__name">{shop.name}</h3>
                    {shop.website !== "" && (
                      <Link
                        className="shop-card__website"
                        href={shop.website}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {shop.website.replace(/^https?:\/\//, "")}
                      </Link>
                    )}
                  </div>
                  <span
                    className={`publication-badge publication-badge--${shop.visibility}`}
                  >
                    {shop.visibility === "published"
                      ? "Published"
                      : shop.visibility === "hidden"
                        ? "Not publicly visible"
                        : "Draft"}
                  </span>
                </div>
                <div className="shop-card__actions">
                  <button
                    type="button"
                    aria-label={`Edit shop ${shop.name}`}
                    onClick={() =>
                      open({
                        kind: "shop",
                        id: shop.id,
                        initial: {
                          name: shop.name,
                          website: shop.website,
                          ...(shop.type === undefined
                            ? {}
                            : { type: shop.type }),
                          photos: shop.photos ?? [],
                          ...(shop.logoPhotoId === undefined
                            ? {}
                            : { logoPhotoId: shop.logoPhotoId }),
                        },
                      })
                    }
                  >
                    Edit shop
                  </button>
                  {shop.published && (
                    <>
                      <button
                        type="button"
                        disabled={
                          shopPublicationState?.id === shop.id &&
                          shopPublicationState.busy
                        }
                        onClick={() => void republishShop(shop.id)}
                      >
                        {shopPublicationState?.id === shop.id &&
                        shopPublicationState.busy
                          ? "Republishing..."
                          : "Republish shop details"}
                      </button>
                      <button
                        type="button"
                        disabled={
                          shopPublicationState?.id === shop.id &&
                          shopPublicationState.busy
                        }
                        onClick={() => void retryPhotoDelivery(shop.id)}
                      >
                        Retry photo delivery
                      </button>
                      {shopPublicationState?.id === shop.id &&
                        shopPublicationState.message !== undefined && (
                          <Message
                            role="status"
                            tone={shopPublicationState.ok ? "success" : "error"}
                          >
                            {shopPublicationState.message}
                          </Message>
                        )}
                    </>
                  )}
                </div>
                <div className="location-list-heading">
                  <h4>Locations</h4>
                  <span>{shop.locations.length}</span>
                </div>
                <ul
                  className="location-grid"
                  aria-label={`Locations for ${shop.name}`}
                >
                  {shop.locations.map((location) => (
                    <li key={location.id}>
                      <article
                        className="location-card"
                        aria-label={`Location ${location.streetLine1 || location.type}`}
                      >
                        <details>
                          <summary className="location-card__header">
                            <div>
                              <strong>{describeLocation(location)}</strong>
                              {location.streetLine2 !== "" && (
                                <span className="location-card__postal">
                                  {location.streetLine2}
                                </span>
                              )}
                              {locationCityLine(location) !== "" && (
                                <span className="location-card__postal">
                                  {locationCityLine(location)}
                                </span>
                              )}
                            </div>
                            <span
                              className={`publication-badge publication-badge--${location.published ? "published" : "draft"}`}
                            >
                              {location.published ? "Published" : "Draft"}
                            </span>
                          </summary>
                          <div className="location-card__details">
                            <LocationHours hours={location.regularHours} />
                            {(location.website || shop.website) !== "" ? (
                              <p>
                                Website:{" "}
                                <a
                                  href={location.website || shop.website}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  {(location.website || shop.website).replace(
                                    /^https?:\/\//,
                                    "",
                                  )}
                                </a>
                              </p>
                            ) : (
                              <p>Website unavailable.</p>
                            )}
                          </div>
                          <div className="location-card__actions">
                            {verify !== undefined &&
                              location.streetLine1 !== "" &&
                              location.latitude !== "" &&
                              location.longitude !== "" && (
                                <button
                                  type="button"
                                  disabled={
                                    verificationBusy || verificationDate === ""
                                  }
                                  onClick={() =>
                                    void confirmLocation(
                                      shop.id,
                                      shop.name,
                                      location,
                                    )
                                  }
                                >
                                  Confirm address and coordinates
                                </button>
                              )}
                            <button
                              type="button"
                              aria-label={`Edit location ${describeLocation(location)}`}
                              onClick={() => {
                                const { id, neighborhoodId, ...values } =
                                  location;
                                open({
                                  kind: "location",
                                  id,
                                  neighborhoodId,
                                  initial: { ...values, shopId: shop.id },
                                });
                              }}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={
                                publicationState?.id === location.id &&
                                publicationState.busy
                              }
                              onClick={() =>
                                void changePublication(
                                  shop.id,
                                  location.id,
                                  location.published
                                    ? "unpublish-location"
                                    : "publish-location",
                                )
                              }
                            >
                              {publicationState?.id === location.id &&
                              publicationState.busy
                                ? "Updating..."
                                : location.published
                                  ? "Unpublish"
                                  : "Publish"}
                            </button>
                          </div>
                        </details>
                        {publicationState?.id === location.id &&
                          publicationState.message !== undefined && (
                            <Message
                              role="status"
                              tone={publicationState.ok ? "success" : "error"}
                            >
                              {publicationState.message}
                            </Message>
                          )}
                      </article>
                    </li>
                  ))}
                </ul>
              </article>
            </li>
          ))}
        </ul>
      )}
      {selection?.kind === "shop" && (
        <Modal
          title={selection.id === undefined ? "New shop" : "Edit shop"}
          onClose={() => setSelection(null)}
          formId={shopFormId}
          busy={shopSaving}
        >
          <ShopDraftForm
            key={selection.formKey}
            save={persistShop}
            uploadPhoto={uploadPhoto}
            initialValues={selection.initial}
            formId={shopFormId}
            onBusyChange={setShopSaving}
          />
        </Modal>
      )}
      {selection?.kind === "location" && (
        <Modal
          title={selection.id === undefined ? "New location" : "Edit location"}
          onClose={() => setSelection(null)}
          formId={locationFormId}
          saveLabel="Save location"
          busy={locationSaving}
        >
          <LocationDraftForm
            key={selection.formKey}
            save={persistLocation}
            shops={shops}
            geography={state.records.geography}
            neighborhoodId={selection.neighborhoodId}
            initialValues={selection.initial}
            formId={locationFormId}
            onBusyChange={setLocationSaving}
          />
        </Modal>
      )}
    </div>
  );
}
