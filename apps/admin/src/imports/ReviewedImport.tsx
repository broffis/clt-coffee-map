import { Message } from "@clt-coffee/ui/message";
import { useState } from "react";

export type ImportOutcome =
  | { readonly ok: true; readonly shops: number; readonly locations: number }
  | { readonly ok: false; readonly message: string };

export function ReviewedImport({
  upload,
  onImported,
}: {
  upload: (file: File) => Promise<ImportOutcome>;
  onImported: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportOutcome | null>(null);

  async function submit() {
    if (file === null || busy) return;
    setBusy(true);
    setResult(null);
    try {
      const outcome = await upload(file);
      setResult(outcome);
      if (outcome.ok) onImported();
    } catch {
      setResult({
        ok: false,
        message: "Import failed. Check the database before retrying.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h3>Initial reviewed import</h3>
      <p>Imports unpublished drafts only into an empty shop database.</p>
      <label>
        Reviewed import JSON
        <input
          type="file"
          accept="application/json,.json"
          disabled={busy}
          onChange={(event) => setFile(event.currentTarget.files?.[0] ?? null)}
        />
      </label>
      <button type="button" disabled={file === null || busy} onClick={submit}>
        {busy ? "Importing..." : "Import unpublished drafts"}
      </button>
      {result?.ok && (
        <Message role="status" tone="success">
          Imported {result.shops} shops and {result.locations} locations as
          unpublished drafts.
        </Message>
      )}
      {result !== null && !result.ok && (
        <Message role="alert" tone="error">
          {result.message}
        </Message>
      )}
    </section>
  );
}
