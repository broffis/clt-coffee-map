import { type ComponentProps, type ReactNode, useId } from "react";
import { Message } from "../message/message.component";

type TextareaProps = ComponentProps<"textarea"> & {
  label: ReactNode;
  labelSuffix?: ReactNode;
  helpText?: ReactNode;
  error?: ReactNode;
  errorRole?: "alert" | "status";
};

export function Textarea({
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
}: TextareaProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hasHelp = helpText != null && typeof helpText !== "boolean";
  const hasError = error != null && typeof error !== "boolean";
  const helpId = `${inputId}-help`;
  const errorId = `${inputId}-error`;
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
        <label htmlFor={inputId}>{label}</label>
        {(props.required ||
          props["aria-required"] === true ||
          props["aria-required"] === "true") && (
          <span className="ui-required-marker" aria-hidden="true">
            *
          </span>
        )}
      </span>
      {labelSuffix}
      <textarea
        id={inputId}
        className={className ? `ui-textarea ${className}` : "ui-textarea"}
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
