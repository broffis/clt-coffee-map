import { type ComponentProps, type ReactNode, useId } from "react";
import { Message } from "../message/message.component";

type CheckboxName =
  | { label: ReactNode; "aria-label"?: string; "aria-labelledby"?: string }
  | { label?: never; "aria-label": string; "aria-labelledby"?: string }
  | { label?: never; "aria-label"?: string; "aria-labelledby": string };

type CheckboxProps = Omit<
  ComponentProps<"input">,
  "type" | "children" | "aria-label" | "aria-labelledby"
> &
  CheckboxName & {
    helpText?: ReactNode;
    error?: ReactNode;
    errorRole?: "alert" | "status";
  };

export function Checkbox({
  id,
  label,
  helpText,
  error,
  errorRole,
  className,
  "aria-describedby": describedBy,
  "aria-invalid": ariaInvalid,
  ...props
}: CheckboxProps) {
  const generatedId = useId();
  const checkboxId = id ?? generatedId;
  const hasHelp = helpText != null && typeof helpText !== "boolean";
  const hasError = error != null && typeof error !== "boolean";
  const helpId = `${checkboxId}-help`;
  const errorId = `${checkboxId}-error`;
  const descriptions = [
    describedBy,
    hasHelp ? helpId : undefined,
    hasError ? errorId : undefined,
  ]
    .filter(Boolean)
    .join(" ");
  const input = (
    <input
      {...props}
      id={checkboxId}
      type="checkbox"
      className={className ? `ui-checkbox ${className}` : "ui-checkbox"}
      aria-describedby={descriptions || undefined}
      aria-invalid={hasError ? true : ariaInvalid}
    />
  );

  return (
    <>
      {label === undefined ? (
        input
      ) : (
        <label htmlFor={checkboxId} className="ui-checkbox-label">
          {input}
          <span>
            {label}
            {(props.required ||
              props["aria-required"] === true ||
              props["aria-required"] === "true") && (
              <span className="ui-required-marker" aria-hidden="true">
                *
              </span>
            )}
          </span>
        </label>
      )}
      {hasHelp && <p id={helpId}>{helpText}</p>}
      {hasError && (
        <Message tone="error" id={errorId} role={errorRole}>
          {error}
        </Message>
      )}
    </>
  );
}
