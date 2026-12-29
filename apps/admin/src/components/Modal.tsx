import { Button } from "@clt-coffee/ui/button";
import { Dialog } from "@clt-coffee/ui/dialog";
import type { ReactNode } from "react";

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
  return (
    <Dialog
      title={title}
      className="admin-modal"
      busy={busy}
      onClose={onClose}
      actions={
        <Button
          type={formId === undefined ? "button" : "submit"}
          form={formId}
          onClick={onSave}
          disabled={busy}
        >
          {busy
            ? "Saving..."
            : (saveLabel ?? (formId === undefined ? "Save" : "Save draft"))}
        </Button>
      }
    >
      {children}
    </Dialog>
  );
}
