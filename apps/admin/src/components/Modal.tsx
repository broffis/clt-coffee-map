import { useEffect, useId, useRef } from "react";
import type { MouseEvent, ReactNode } from "react";

export function Modal({
  title,
  children,
  onClose,
  onSave,
  formId,
  busy = false,
  saveLabel,
}: {
  readonly title: string;
  readonly children: ReactNode;
  readonly onClose: () => void;
  readonly busy?: boolean;
  readonly saveLabel?: string;
} & (
  | { readonly onSave: () => void; readonly formId?: never }
  | { readonly onSave?: never; readonly formId: string }
)) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) {
      return;
    }
    dialog.showModal();
    return () => dialog.close();
  }, []);

  function dismissOutside(event: MouseEvent<HTMLDialogElement>) {
    if (event.target !== event.currentTarget) {
      return;
    }
    const { left, right, top, bottom } =
      event.currentTarget.getBoundingClientRect();
    if (
      event.clientX < left ||
      event.clientX > right ||
      event.clientY < top ||
      event.clientY > bottom
    ) {
      if (!busy) onClose();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="admin-modal"
      aria-labelledby={titleId}
      onClick={dismissOutside}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.defaultPrevented) {
          event.preventDefault();
          if (!busy) onClose();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <header className="admin-modal__header">
        <h2 id={titleId}>{title}</h2>
        <button type="button" onClick={onClose} disabled={busy}>
          Close
        </button>
      </header>
      <div className="admin-modal__content">{children}</div>
      <footer className="admin-modal__actions">
        <button
          type={formId === undefined ? "button" : "submit"}
          form={formId}
          onClick={onSave}
          disabled={busy}
        >
          {busy
            ? "Saving..."
            : (saveLabel ?? (formId === undefined ? "Save" : "Save draft"))}
        </button>
      </footer>
    </dialog>
  );
}
