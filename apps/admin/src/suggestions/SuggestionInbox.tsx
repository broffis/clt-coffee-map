import type { SuggestionRecord } from "@clt-coffee/suggestions";
import { useState } from "react";
import type {
  SuggestionAction,
  SuggestionActionOutcome,
  SuggestionLoadOutcome,
} from "./suggestion-client";

export function SuggestionInbox({
  load,
  action,
}: {
  readonly load: () => Promise<SuggestionLoadOutcome>;
  readonly action: (
    input: SuggestionAction,
  ) => Promise<SuggestionActionOutcome>;
}) {
  const [records, setRecords] = useState<readonly SuggestionRecord[] | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [confirmId, setConfirmId] = useState<string | null>(null);

  async function refresh() {
    setBusy(true);
    setMessage("");
    try {
      const result = await load();
      if (result.ok) {
        setRecords(result.suggestions);
      } else {
        setRecords(null);
        setMessage(result.message);
      }
    } catch {
      setRecords(null);
      setMessage("The inbox could not be loaded. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function perform(input: SuggestionAction) {
    setBusy(true);
    setMessage("");
    try {
      const result = await action(input);
      setConfirmId(null);
      if (!result.ok) {
        setMessage(result.message);
        return;
      }
      const refreshed = await load();
      if (refreshed.ok) {
        setRecords(refreshed.suggestions);
        setMessage("Action saved.");
      } else {
        setRecords(null);
        setMessage(
          `Action saved, but the inbox could not be refreshed. ${refreshed.message}`,
        );
      }
    } catch {
      setRecords(null);
      setMessage(
        "The action or inbox refresh could not be confirmed. Reload the inbox.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="inbox-heading">
      <h2 id="inbox-heading">Visitor suggestions</h2>
      <p>
        Suggestions are private and do not publish changes. Unretained entries,
        including unread ones, become eligible for deletion 30 days after
        submission. Removing retention can make an older entry eligible
        immediately.
      </p>
      <button type="button" onClick={refresh} disabled={busy}>
        {busy ? "Working..." : "Load inbox"}
      </button>
      <p role="status">{message}</p>
      {records?.length === 0 && <p>No suggestions in the inbox.</p>}
      {records?.map((record) => (
        <article key={record.id}>
          <h3>{record.name}</h3>
          <p>{record.details}</p>
          <p>Email: {record.email}</p>
          {record.address && <p>Address: {record.address}</p>}
          {record.link && <p>Link: {record.link}</p>}
          <p>
            Submitted:{" "}
            <time dateTime={record.createdAt}>{record.createdAt}</time>
          </p>
          <p>
            {record.reviewedAt
              ? `Reviewed: ${record.reviewedAt} by ${record.reviewedBy}`
              : "Not reviewed"}
            {" · "}
            {record.retained ? "Retained" : "Not retained"}
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => perform({ id: record.id, action: "review" })}
          >
            Mark reviewed
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              perform({
                id: record.id,
                action: "retain",
                retained: !record.retained,
              })
            }
          >
            {record.retained ? "Remove retention" : "Retain"}
          </button>
          {confirmId === record.id ? (
            <div>
              <p>Permanently delete this suggestion?</p>
              <button
                type="button"
                disabled={busy}
                onClick={() => perform({ id: record.id, action: "delete" })}
              >
                Confirm delete
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmId(null)}
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmId(record.id)}
            >
              Delete
            </button>
          )}
        </article>
      ))}
    </section>
  );
}
