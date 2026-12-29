import { type ComponentProps, type ReactNode, useId } from "react";
import { Message } from "../message/message.component";

type SelectProps = ComponentProps<"select"> & {
  label: ReactNode;
  labelSuffix?: ReactNode;
  helpText?: ReactNode;
  error?: ReactNode;
  errorRole?: "alert" | "status";
};

export function Select({
  id,
  label,
  labelSuffix,
  helpText,
  error,
  errorRole,
  className,
  "aria-describedby": describedBy,
  "aria-invalid": ariaInvalid,
  ...props
}: SelectProps) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  const hasHelp = helpText != null && typeof helpText !== "boolean";
  const hasError = error != null && typeof error !== "boolean";
  const helpId = `${selectId}-help`;
  const errorId = `${selectId}-error`;
  const descriptions = [
    describedBy,
    hasHelp ? helpId : undefined,
    hasError ? errorId : undefined,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <>
      <span>
        <label htmlFor={selectId}>{label}</label>
        {(props.required ||
          props["aria-required"] === true ||
          props["aria-required"] === "true") && (
          <span className="ui-required-marker" aria-hidden="true">
            *
          </span>
        )}
      </span>
      {labelSuffix}
      <select
        id={selectId}
        className={className ? `ui-select ${className}` : "ui-select"}
        aria-describedby={descriptions || undefined}
        aria-invalid={hasError ? true : ariaInvalid}
        {...props}
      />
      {hasHelp && <p id={helpId}>{helpText}</p>}
      {hasError && (
        <Message tone="error" id={errorId} role={errorRole}>
          {error}
        </Message>
      )}
    </>
  );
}
