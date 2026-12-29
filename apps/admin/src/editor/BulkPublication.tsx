import { Message } from "@clt-coffee/ui/message";
import { useState } from "react";
import type {
  BulkAction,
  BulkPreview,
  BulkRequest,
} from "./bulk-publication-client";

export function BulkPublication({
  request,
  refresh,
}: {
  readonly request: BulkRequest;
  readonly refresh: (failureContext?: string) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{
    action: BulkAction;
    data: BulkPreview;
  } | null>(null);
  const [message, setMessage] = useState<{
    ok: boolean;
    text: string;
    issues?: readonly string[];
  } | null>(null);

  async function run(
    action: BulkAction,
    phase: "preview" | "apply",
    token?: string,
  ) {
    setBusy(true);
    setMessage(null);
    if (phase === "apply") setPreview(null);
    try {
      const result = await request(action, phase, token);
      if (!result.ok) {
        setPreview(null);
        setMessage({ ok: false, text: result.message, issues: result.issues });
        if (phase === "apply") await refresh(result.message);
      } else if (phase === "preview") {
        setPreview({ action, data: result });
      } else {
        const text =
          "Bulk publication completed. Public updates depend on regeneration.";
        setMessage({ ok: true, text });
        await refresh(text);
      }
    } catch (error) {
      console.error("Bulk publication failed", error);
      const text =
        phase === "apply"
          ? "The bulk outcome is uncertain. Check publication and delivery status before retrying."
          : "Bulk preview could not be loaded.";
      setPreview(null);
      setMessage({ ok: false, text });
      if (phase === "apply") await refresh(text);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section aria-label="Bulk publication">
      <h3>Bulk publication</h3>
      <p>
        Applies to all shops and locations, including those hidden by filters.
        Stop other edits and publishing during the operation.
      </p>
      <p>
        Publish replaces all published snapshots with drafts. Unpublish hides
        all locations but retains shop snapshots. Photo delivery and public
        regeneration occur after the database transaction.
      </p>
      <p>
        The public regeneration hook must support bulk publication events.
        Delivery or regeneration can fail after database changes are saved.
      </p>
      <button
        type="button"
        disabled={busy}
        onClick={() => void run("publish", "preview")}
      >
        Preview publish all
      </button>{" "}
      <button
        type="button"
        disabled={busy}
        onClick={() => void run("unpublish", "preview")}
      >
        Preview unpublish all
      </button>
      {busy && <p role="status">Processing bulk publication...</p>}
      {message !== null && (
        <div role={message.ok ? "status" : "alert"}>
          <Message>{message.text}</Message>
          {message.issues !== undefined && (
            <ul>
              {message.issues.map((issue) => (
                <li key={issue}>{issue}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {preview !== null && (
        <div>
          <p>
            {preview.data.shopCount} shop snapshots and{" "}
            {preview.data.locationCount} location snapshots will be updated.
          </p>
          <details>
            <summary>Review affected records</summary>
            <ul>
              {preview.data.shops.map((shop) => (
                <li key={shop.id}>
                  {shop.name} ({shop.id})
                </li>
              ))}
            </ul>
            <ul>
              {preview.data.locations.map((location) => (
                <li key={location.id}>
                  Location {location.id} (shop {location.shopId})
                </li>
              ))}
            </ul>
          </details>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void run(preview.action, "apply", preview.data.token)
            }
          >
            Confirm {preview.action} all
          </button>{" "}
          <button
            type="button"
            disabled={busy}
            onClick={() => setPreview(null)}
          >
            Cancel
          </button>
        </div>
      )}
    </section>
  );
}
