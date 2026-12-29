import type { SuggestionRecord } from "@clt-coffee/suggestions";
import { Message } from "@clt-coffee/ui/message";
import { useEffect, useRef, useState } from "react";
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
  const [message, setMessage] = useState({ text: "", ok: false });
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const loadButton = useRef<HTMLButtonElement>(null);
  const confirmButton = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (busy) return;
    if (confirmId !== null) {
      confirmButton.current?.focus();
    } else if (returnFocus.current !== null) {
      if (returnFocus.current.isConnected) {
        returnFocus.current.focus();
      } else {
        loadButton.current?.focus();
      }
      returnFocus.current = null;
    }
  }, [busy, confirmId]);

  async function refresh() {
    setBusy(true);
    setMessage({ text: "", ok: false });
    try {
      const result = await load();
      if (result.ok) {
        setRecords(result.suggestions);
      } else {
        setRecords(null);
        setMessage({ text: result.message, ok: false });
      }
    } catch {
      setRecords(null);
      setMessage({
        text: "The inbox could not be loaded. Try again.",
        ok: false,
      });
    } finally {
      setBusy(false);
    }
  }

  async function perform(input: SuggestionAction) {
    setBusy(true);
    setMessage({ text: "", ok: false });
    try {
      const result = await action(input);
      setConfirmId(null);
      if (!result.ok) {
        setMessage({ text: result.message, ok: false });
        return;
      }
      const refreshed = await load();
      if (refreshed.ok) {
        setRecords(refreshed.suggestions);
        setMessage({ text: "Action saved.", ok: true });
      } else {
        setRecords(null);
        setMessage({
          text: `Action saved, but the inbox could not be refreshed. ${refreshed.message}`,
          ok: false,
        });
      }
    } catch {
      setRecords(null);
      setMessage({
        text: "The action or inbox refresh could not be confirmed. Reload the inbox.",
        ok: false,
      });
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
      <button ref={loadButton} type="button" onClick={refresh} disabled={busy}>
        {busy ? "Working..." : "Load inbox"}
      </button>
      <Message role="status" tone={message.ok ? "success" : "error"}>
        {message.text}
      </Message>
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
          <button
            type="button"
            disabled={busy}
            hidden={confirmId === record.id}
            onClick={(event) => {
              returnFocus.current = event.currentTarget;
              setConfirmId(record.id);
            }}
          >
            Delete
          </button>
          {confirmId === record.id && (
            <div>
              <p>Permanently delete this suggestion?</p>
              <button
                ref={confirmButton}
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
          )}
        </article>
      ))}
    </section>
  );
}
