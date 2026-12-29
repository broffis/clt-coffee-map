import {
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
} from "react";
import { Button } from "../button/button.component";

type DialogProps = Omit<
  ComponentProps<"dialog">,
  "open" | "onClose" | "title"
> & {
  readonly title: ReactNode;
  readonly onClose: () => void;
  readonly busy?: boolean;
  readonly actions?: ReactNode;
};

export function Dialog({
  title,
  onClose,
  busy = false,
  actions,
  children,
  className,
  ref,
  onClick,
  onKeyDown,
  onCancel,
  ...props
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useImperativeHandle(ref, () => dialogRef.current as HTMLDialogElement, []);

  // A layout effect closes the dialog before React removes it, which lets the
  // browser return focus to the element that was focused when it opened.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  function requestClose() {
    if (!busy) onClose();
  }

  function dismissOutside(event: MouseEvent<HTMLDialogElement>) {
    if (event.target !== event.currentTarget) return;
    const { left, right, top, bottom } =
      event.currentTarget.getBoundingClientRect();
    if (
      event.clientX < left ||
      event.clientX > right ||
      event.clientY < top ||
      event.clientY > bottom
    ) {
      requestClose();
    }
  }

  return (
    <dialog
      aria-labelledby={titleId}
      {...props}
      ref={dialogRef}
      className={className ? `ui-dialog ${className}` : "ui-dialog"}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) dismissOutside(event);
      }}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (event.key === "Escape" && !event.defaultPrevented) {
          event.preventDefault();
          requestClose();
        }
      }}
      onCancel={(event) => {
        onCancel?.(event);
        if (!event.defaultPrevented) {
          event.preventDefault();
          requestClose();
        }
      }}
    >
      <header className="ui-dialog__header">
        <h2 id={titleId}>{title}</h2>
        <Button
          className="ui-dialog__close"
          aria-label="Close"
          onClick={onClose}
          disabled={busy}
        >
          <svg
            aria-hidden="true"
            focusable="false"
            viewBox="0 0 16 16"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <path d="m4 4 8 8M12 4l-8 8" />
          </svg>
        </Button>
      </header>
      <div className="ui-dialog__content">{children}</div>
      {actions && <footer className="ui-dialog__actions">{actions}</footer>}
    </dialog>
  );
}
