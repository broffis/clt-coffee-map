import { useCallback, useEffect, useState } from "react";
import type {
  ClassificationConfirm,
  ClassificationCutover,
  ClassificationLoad,
  ClassificationOutcome,
  ClassificationReviewData,
  CutoverOutcome,
} from "./classification-client";
import type { ClassificationIssue } from "./review";

const issueMessages: Record<ClassificationIssue["reason"], string> = {
  unreviewed: "confirm its classification.",
  stale: "changed since confirmation; review and confirm again.",
  invalid:
    "classification or resulting published location is invalid; correct the record before confirming again.",
  "missing-shop": "its parent shop is missing; repair the shop reference.",
};

export function ClassificationReview({
  load,
  confirm,
  cutover,
  regenerate,
}: {
  readonly load: ClassificationLoad;
  readonly confirm: ClassificationConfirm;
  readonly cutover: ClassificationCutover;
  readonly regenerate?: () => Promise<ClassificationOutcome>;
}) {
  const [busy, setBusy] = useState(false);
  const [data, setData] = useState<ClassificationReviewData | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [issues, setIssues] = useState<readonly ClassificationIssue[]>([]);
  const [regenerationPending, setRegenerationPending] = useState(false);
  const [cutoverAcknowledged, setCutoverAcknowledged] = useState(false);
  const [shopValues, setShopValues] = useState<Record<string, string>>({});
  const [locationValues, setLocationValues] = useState<Record<string, string>>(
    {},
  );
  const [preview, setPreview] = useState<Extract<
    CutoverOutcome,
    { ok: true }
  > | null>(null);

  const reload = useCallback(
    async (confirmed?: { kind: "shop" | "location"; id: string }) => {
      setBusy(true);
      setMessage(null);
      try {
        const next = await load();
        setData(next);
        setShopValues((previous) =>
          Object.fromEntries(
            next.shops.map((shop) => [
              shop.id,
              confirmed?.kind === "shop" && confirmed.id === shop.id
                ? (shop.draft.type ?? shop.suggestedType ?? "")
                : (previous[shop.id] ??
                  shop.draft.type ??
                  shop.suggestedType ??
                  ""),
            ]),
          ),
        );
        setLocationValues((previous) =>
          Object.fromEntries(
            next.locations.map((location) => [
              location.id,
              confirmed?.kind === "location" && confirmed.id === location.id
                ? (location.draft.format ?? location.suggestedFormat ?? "")
                : (previous[location.id] ??
                  location.draft.format ??
                  location.suggestedFormat ??
                  ""),
            ]),
          ),
        );
        return true;
      } catch (error) {
        setMessage(
          error instanceof Error
            ? error.message
            : "The classification review could not be loaded.",
        );
        return false;
      } finally {
        setBusy(false);
      }
    },
    [load],
  );

  useEffect(() => {
    void reload();
  }, [reload]);

  async function confirmRecord(
    kind: "shop" | "location",
    id: string,
    value: string,
    fingerprint: string,
  ) {
    if (value === "") return;
    setBusy(true);
    setMessage(null);
    setPreview(null);
    try {
      const result = await confirm(
        kind,
        id,
        value as Parameters<typeof confirm>[2],
        fingerprint,
      );
      if (result.ok) {
        if (await reload({ kind, id })) {
          setMessage("Classification confirmed.");
        }
      } else {
        await reload();
        setMessage(result.message);
      }
    } catch (error) {
      console.error("Classification confirmation failed", error);
      setMessage(
        "Confirmation outcome is uncertain. Load review to check the saved status before retrying.",
      );
    } finally {
      setBusy(false);
    }
  }

  function isConfirmed(
    kind: "shop" | "location",
    id: string,
    fingerprint: string,
    selectedValue: string | undefined,
    savedValue: string | undefined,
  ) {
    return (
      selectedValue === savedValue &&
      data?.reviews.some(
        (review) =>
          review.kind === kind &&
          review.id === id &&
          review.fingerprint === fingerprint,
      ) === true
    );
  }

  async function previewCutover() {
    setBusy(true);
    setMessage(null);
    setIssues([]);
    setCutoverAcknowledged(false);
    try {
      const result = await cutover("preview");
      if (result.ok) {
        setPreview(result);
      } else {
        setPreview(null);
        setMessage(result.message);
        setIssues(result.issues ?? []);
      }
    } catch (error) {
      console.error("Classification cutover preview failed", error);
      setPreview(null);
      setMessage("The classification cutover could not be previewed.");
    } finally {
      setBusy(false);
    }
  }

  async function applyCutover() {
    if (preview === null || !cutoverAcknowledged) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await cutover("apply", preview.token, "manual");
      if (result.ok) {
        setPreview(null);
        setRegenerationPending(false);
        const reloaded = await reload();
        const outcome = result.publicUpdatePending
          ? "Classification changes were saved. Public output is pending: run pnpm build and verify the public output before removing migration code."
          : "Classification cutover saved and public regeneration requested. Verify the public deployment.";
        setMessage(
          reloaded ? outcome : `${outcome} The review could not be reloaded.`,
        );
      } else {
        setPreview(null);
        setMessage(result.message);
        setRegenerationPending(result.regenerationPending === true);
      }
    } catch (error) {
      console.error("Classification cutover failed", error);
      setPreview(null);
      setMessage(
        "Cutover outcome is uncertain. Check saved classifications before retrying.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function retryRegeneration() {
    if (regenerate === undefined) return;
    setBusy(true);
    try {
      const result = await regenerate();
      if (result.ok) {
        setRegenerationPending(false);
        setMessage(
          "Public regeneration requested. Verify the public deployment before removing migration code.",
        );
      } else {
        setMessage(result.message);
      }
    } catch (error) {
      console.error("Classification regeneration failed", error);
      setMessage(
        "Public regeneration could not be requested. Retry regeneration without applying cutover again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className="classification-review"
      aria-label="Classification review"
    >
      <div className="classification-review__heading">
        <div>
          <h2>Classification review</h2>
          <p>Confirm every shop type and location format before cutover.</p>
        </div>
        <button type="button" disabled={busy} onClick={() => void reload()}>
          Load review
        </button>
      </div>
      {message !== null && <p role="status">{message}</p>}
      {regenerationPending && regenerate !== undefined && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void retryRegeneration()}
        >
          Retry public regeneration
        </button>
      )}
      {issues.length > 0 && (
        <ul aria-label="Cutover review issues">
          {issues.map((issue) => (
            <li key={`${issue.kind}:${issue.id}:${issue.reason}`}>
              {`${issue.kind === "shop" ? "Shop" : "Location"} ${issue.id}: ${issueMessages[issue.reason]}`}
            </li>
          ))}
        </ul>
      )}
      {data !== null && (
        <>
          <h3>Shops</h3>
          {data.shops.length === 0 ? (
            <p>No shops need review.</p>
          ) : (
            <div className="classification-table-wrap">
              <table className="classification-table">
                <thead>
                  <tr>
                    <th scope="col">Shop</th>
                    <th scope="col">Primary type</th>
                    <th scope="col">Suggested</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {data.shops.map((shop) => (
                    <tr key={shop.id}>
                      <th scope="row">{shop.draft.name}</th>
                      <td>
                        <label>
                          <span className="classification-table__sr-only">
                            Shop {shop.id} type
                          </span>
                          <select
                            aria-label={`Shop ${shop.id} type`}
                            value={shopValues[shop.id] ?? ""}
                            onChange={(event) =>
                              setShopValues((values) => ({
                                ...values,
                                [shop.id]: event.target.value,
                              }))
                            }
                          >
                            <option value="">Choose a type</option>
                            <option value="roaster">Roaster</option>
                            <option value="cafe">Cafe</option>
                            <option value="bakery">Bakery</option>
                          </select>
                        </label>
                      </td>
                      <td>
                        {shop.suggestedType === null
                          ? "No suggestion"
                          : `Suggested: ${shop.suggestedType}`}
                      </td>
                      <td>
                        <button
                          type="button"
                          aria-label={`${isConfirmed("shop", shop.id, shop.fingerprint, shopValues[shop.id], shop.draft.type) ? "Confirmed" : "Confirm"} shop ${shop.id}`}
                          disabled={
                            busy ||
                            !shopValues[shop.id] ||
                            isConfirmed(
                              "shop",
                              shop.id,
                              shop.fingerprint,
                              shopValues[shop.id],
                              shop.draft.type,
                            )
                          }
                          onClick={() =>
                            void confirmRecord(
                              "shop",
                              shop.id,
                              shopValues[shop.id] ?? "",
                              shop.fingerprint,
                            )
                          }
                        >
                          {isConfirmed(
                            "shop",
                            shop.id,
                            shop.fingerprint,
                            shopValues[shop.id],
                            shop.draft.type,
                          )
                            ? "Confirmed"
                            : "Confirm"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h3>Locations</h3>
          {data.locations.length === 0 ? (
            <p>No locations need review.</p>
          ) : (
            <div className="classification-table-wrap">
              <table className="classification-table">
                <thead>
                  <tr>
                    <th scope="col">Shop</th>
                    <th scope="col">Location</th>
                    <th scope="col">Format</th>
                    <th scope="col">Suggested</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {data.locations.map((location) => (
                    <tr key={location.id}>
                      <td>
                        {data.shops.find((shop) => shop.id === location.shopId)
                          ?.draft.name ?? `Missing shop: ${location.shopId}`}
                      </td>
                      <th scope="row">
                        {[
                          location.draft.address?.streetLine1,
                          location.draft.address?.streetLine2,
                          location.draft.address?.postalCode,
                        ]
                          .filter(Boolean)
                          .join(", ") || location.id}
                      </th>
                      <td>
                        <label>
                          <span className="classification-table__sr-only">
                            Location {location.id} format
                          </span>
                          <select
                            aria-label={`Location ${location.id} format`}
                            value={locationValues[location.id] ?? ""}
                            onChange={(event) =>
                              setLocationValues((values) => ({
                                ...values,
                                [location.id]: event.target.value,
                              }))
                            }
                          >
                            <option value="">Choose a format</option>
                            <option value="brick-and-mortar">
                              Brick-and-Mortar
                            </option>
                            <option value="mobile">Mobile</option>
                          </select>
                        </label>
                      </td>
                      <td>
                        {location.suggestedFormat === null
                          ? "No suggestion"
                          : `Suggested: ${location.suggestedFormat}`}
                      </td>
                      <td>
                        <button
                          type="button"
                          aria-label={`${isConfirmed("location", location.id, location.fingerprint, locationValues[location.id], location.draft.format) ? "Confirmed" : "Confirm"} location ${location.id}`}
                          disabled={
                            busy ||
                            !locationValues[location.id] ||
                            isConfirmed(
                              "location",
                              location.id,
                              location.fingerprint,
                              locationValues[location.id],
                              location.draft.format,
                            )
                          }
                          onClick={() =>
                            void confirmRecord(
                              "location",
                              location.id,
                              locationValues[location.id] ?? "",
                              location.fingerprint,
                            )
                          }
                        >
                          {isConfirmed(
                            "location",
                            location.id,
                            location.fingerprint,
                            locationValues[location.id],
                            location.draft.format,
                          )
                            ? "Confirmed"
                            : "Confirm"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="classification-cutover">
            <h3>One-time classification cutover</h3>
            <p>
              Do not apply until the new public discovery, deployment, and
              recovery procedures have been verified.
            </p>
            <p>
              Stop all writers first. This updates only existing published
              classification fields, not unrelated draft changes.
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => void previewCutover()}
            >
              Preview cutover
            </button>
            {preview !== null && (
              <div role="status">
                <p>
                  {preview.shopCount} shop records and {preview.locationCount}{" "}
                  location records will be updated.
                </p>
                <label>
                  <input
                    type="checkbox"
                    checked={cutoverAcknowledged}
                    disabled={busy}
                    onChange={(event) =>
                      setCutoverAcknowledged(event.target.checked)
                    }
                  />
                  I have stopped all writers and will rebuild public output
                  after cutover.
                </label>
                <button
                  type="button"
                  disabled={busy || !cutoverAcknowledged}
                  onClick={() => void applyCutover()}
                >
                  Apply classification cutover
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setPreview(null)}
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
