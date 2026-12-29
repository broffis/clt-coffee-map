import { fireEvent, render, screen } from "@testing-library/react";
import { createRef, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { withSharedStyles } from "../../../../tests/shared-style-helper";
import { Textarea } from "./textarea.component";

function ControlledTextarea({
  onChange,
}: {
  onChange: (value: string) => void;
}) {
  const [value, setValue] = useState("");
  return (
    <Textarea
      label="Details"
      value={value}
      onChange={(event) => {
        onChange(event.target.value);
        setValue(event.target.value);
      }}
    />
  );
}

describe("Textarea", () => {
  it("uses the shared disabled appearance inside a disabled fieldset", () => {
    withSharedStyles(() => {
      render(
        <fieldset disabled>
          <Textarea label="Details" />
        </fieldset>,
      );
      const textarea = screen.getByRole("textbox", { name: "Details" });
      expect(textarea).toBeDisabled();
      expect(getComputedStyle(textarea).backgroundColor).toBe(
        "rgb(229, 229, 229)",
      );
      expect(getComputedStyle(textarea).opacity).toBe("0.25");
    });
  });

  it("shows a required marker for native and ARIA required fields only", () => {
    const { rerender } = render(<Textarea label="Details" required />);
    const marker = screen.getByText("*");
    expect(marker).toHaveClass("ui-required-marker");
    expect(marker.textContent).toBe("*");
    expect(marker).toHaveAttribute("aria-hidden", "true");
    expect(marker.previousElementSibling).toHaveAttribute(
      "for",
      screen.getByRole("textbox", { name: "Details" }).id,
    );
    expect(screen.getByRole("textbox", { name: "Details" })).toBeRequired();

    rerender(<Textarea label="Details" aria-required="true" />);
    expect(screen.getByText("*")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Details" })).toBeRequired();

    rerender(<Textarea label="Details" aria-required="false" />);
    expect(screen.queryByText("*")).not.toBeInTheDocument();
  });

  it("renders a labeled native textarea with forwarded props and ref", () => {
    const ref = createRef<HTMLTextAreaElement>();
    const onBlur = vi.fn();
    render(
      <Textarea
        id="details"
        label="Details"
        name="details"
        required
        maxLength={3000}
        rows={4}
        defaultValue="Example"
        className="custom-textarea"
        ref={ref}
        onBlur={onBlur}
      />,
    );

    const input = screen.getByRole("textbox", { name: "Details" });
    expect(input.tagName).toBe("TEXTAREA");
    expect(input).toHaveAttribute("id", "details");
    expect(input).toHaveAttribute("name", "details");
    expect(input).toHaveAttribute("maxlength", "3000");
    expect(input).toHaveAttribute("rows", "4");
    expect(input).toBeRequired();
    expect(input).toHaveValue("Example");
    expect(input).toHaveClass("ui-textarea", "custom-textarea");
    expect(ref.current).toBe(input);
    fireEvent.blur(input);
    expect(onBlur).toHaveBeenCalledOnce();
  });

  it("supports controlled input and change callbacks", () => {
    const onChange = vi.fn();
    render(<ControlledTextarea onChange={onChange} />);
    const input = screen.getByRole("textbox", { name: "Details" });
    fireEvent.change(input, { target: { value: "A new cafe" } });
    expect(onChange).toHaveBeenCalledWith("A new cafe");
    expect(input).toHaveValue("A new cafe");
    expect(input.id).not.toBe("");
  });

  it("combines help, error, and caller descriptions without forcing alerts", () => {
    render(
      <>
        <p id="external-help">Additional context</p>
        <Textarea
          id="details"
          label="Details"
          aria-describedby="external-help"
          helpText="Describe the shop."
          error="Enter details."
        />
      </>,
    );

    const input = screen.getByRole("textbox", { name: "Details" });
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute(
      "aria-describedby",
      "external-help details-help details-error",
    );
    expect(input).toHaveAccessibleDescription(
      "Additional context Describe the shop. Enter details.",
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("lets callers announce errors and render adjacent content", () => {
    render(
      <Textarea
        id="details"
        label="Details"
        labelSuffix={<span>Additional label content</span>}
        aria-required="true"
        error="Enter details."
        errorRole="alert"
      />,
    );

    expect(screen.getByRole("textbox", { name: "Details" })).toBeRequired();
    expect(screen.getByRole("alert")).toHaveTextContent("Enter details.");
    expect(screen.getByText("Additional label content")).toBeInTheDocument();
  });

  it("removes stale error descriptions when validation clears", () => {
    const { rerender } = render(
      <Textarea
        id="details"
        label="Details"
        helpText="Describe the shop."
        error="Enter details."
      />,
    );
    rerender(
      <Textarea
        id="details"
        label="Details"
        helpText="Describe the shop."
        aria-invalid={false}
      />,
    );

    const input = screen.getByRole("textbox", { name: "Details" });
    expect(input).toHaveAttribute("aria-invalid", "false");
    expect(input).toHaveAttribute("aria-describedby", "details-help");
    expect(screen.queryByText("Enter details.")).not.toBeInTheDocument();
  });

  it("does not render help or mark the textarea invalid for false conditions", () => {
    render(<Textarea label="Details" helpText={false} error={false} />);
    const input = screen.getByRole("textbox", { name: "Details" });
    expect(input).not.toHaveAttribute("aria-invalid");
    expect(input).not.toHaveAttribute("aria-describedby");
  });

  it("shows its error as an error message", () => {
    render(<Textarea label="Details" error="Enter details." />);
    expect(screen.getByText("Enter details.")).toHaveClass("ui-message--error");
  });

  it("renders a labeled textarea and description on the server", () => {
    const markup = renderToStaticMarkup(
      <Textarea label="Details" helpText="Describe the shop." />,
    );
    const document = new DOMParser().parseFromString(markup, "text/html");
    const input = document.querySelector("textarea");
    const label = document.querySelector("label");
    const description = document.querySelector("p");
    expect(input?.id).toBeTruthy();
    expect(label?.htmlFor).toBe(input?.id);
    expect(input?.getAttribute("aria-describedby")).toBe(description?.id);
    expect(description?.textContent).toBe("Describe the shop.");
  });
});
