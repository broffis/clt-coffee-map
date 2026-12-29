import { fireEvent, render, screen } from "@testing-library/react";
import { createRef, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { withSharedStyles } from "../../../../tests/shared-style-helper";
import { Checkbox } from "./checkbox.component";

function ControlledCheckbox({
  onChange,
}: {
  onChange: (value: boolean) => void;
}) {
  const [checked, setChecked] = useState(false);
  return (
    <Checkbox
      label="Cafe"
      checked={checked}
      onChange={(event) => {
        onChange(event.target.checked);
        setChecked(event.target.checked);
      }}
    />
  );
}

describe("Checkbox", () => {
  it("renders a labeled native checkbox with props, ref, and label activation", () => {
    const ref = createRef<HTMLInputElement>();
    const onChange = vi.fn();
    render(
      <Checkbox
        id="cafe"
        label="Cafe"
        name="type"
        value="cafe"
        defaultChecked
        className="custom-checkbox"
        ref={ref}
        onChange={onChange}
      />,
    );
    const checkbox = screen.getByRole("checkbox", { name: "Cafe" });
    expect(checkbox).toHaveAttribute("type", "checkbox");
    expect(checkbox).toHaveAttribute("id", "cafe");
    expect(checkbox).toHaveAttribute("name", "type");
    expect(checkbox).toHaveAttribute("value", "cafe");
    expect(checkbox).toHaveClass("ui-checkbox", "custom-checkbox");
    expect(checkbox).toBeChecked();
    expect(ref.current).toBe(checkbox);
    fireEvent.click(screen.getByText("Cafe"));
    expect(checkbox).not.toBeChecked();
    expect(onChange).toHaveBeenCalledOnce();
  });

  it("supports controlled checked state and change callbacks", () => {
    const onChange = vi.fn();
    render(<ControlledCheckbox onChange={onChange} />);
    const checkbox = screen.getByRole("checkbox", { name: "Cafe" });
    expect(checkbox.id).not.toBe("");
    fireEvent.click(checkbox);
    expect(checkbox).toBeChecked();
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("supports an accessible name without a visible label", () => {
    render(<Checkbox aria-label="Monday closed" defaultChecked />);
    expect(
      screen.getByRole("checkbox", { name: "Monday closed" }),
    ).toBeChecked();
    expect(document.querySelector("label")).not.toBeInTheDocument();
  });

  it("supports an external label and leaves errors unannounced by default", () => {
    render(
      <>
        <span id="checkbox-name">Monday closed</span>
        <Checkbox aria-labelledby="checkbox-name" error="Review this day." />
      </>,
    );
    const checkbox = screen.getByRole("checkbox", { name: "Monday closed" });
    expect(checkbox).toHaveAccessibleDescription("Review this day.");
    expect(checkbox).toHaveAttribute("aria-invalid", "true");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("uses the shared disabled appearance inside a disabled fieldset", () => {
    withSharedStyles(() => {
      render(
        <fieldset disabled>
          <Checkbox label="Cafe" />
        </fieldset>,
      );
      const checkbox = screen.getByRole("checkbox", { name: "Cafe" });
      expect(checkbox).toBeDisabled();
      expect(getComputedStyle(checkbox).backgroundColor).toBe(
        "rgb(229, 229, 229)",
      );
      expect(getComputedStyle(checkbox).opacity).toBe("0.25");
      checkbox.click();
      expect(checkbox).not.toBeChecked();
    });
  });

  it("shows a required marker and combines help, error, and caller descriptions", () => {
    const { rerender } = render(
      <>
        <p id="context">Additional context.</p>
        <Checkbox
          id="cafe"
          label="Cafe"
          aria-required="true"
          aria-describedby="context"
          helpText="Select if applicable."
          error="Select a type."
          errorRole="alert"
        />
      </>,
    );
    const checkbox = screen.getByRole("checkbox", { name: "Cafe" });
    expect(checkbox).toBeRequired();
    expect(checkbox).toHaveAttribute("aria-invalid", "true");
    expect(checkbox).toHaveAccessibleDescription(
      "Additional context. Select if applicable. Select a type.",
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Select a type.");
    expect(screen.getByText("*").textContent).toBe("*");
    expect(screen.getByText("*")).toHaveAttribute("aria-hidden", "true");

    rerender(
      <Checkbox
        label="Cafe"
        aria-required="false"
        helpText={false}
        error={false}
      />,
    );
    const updated = screen.getByRole("checkbox", { name: "Cafe" });
    expect(updated).not.toHaveAttribute("aria-invalid");
    expect(updated).not.toHaveAttribute("aria-describedby");
    expect(screen.queryByText("*")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("visibly marks invalid checkboxes", () => {
    withSharedStyles(() => {
      render(<Checkbox label="Cafe" error="Choose a type." />);
      expect(getComputedStyle(screen.getByRole("checkbox")).outline).toContain(
        "2px solid",
      );
    });
  });

  it("shows its error as an error message", () => {
    render(<Checkbox label="Cafe" error="Select a type." />);
    expect(screen.getByText("Select a type.")).toHaveClass("ui-message--error");
  });

  it("renders a labeled checkbox and descriptions on the server", () => {
    const markup = renderToStaticMarkup(
      <Checkbox label="Cafe" required helpText="Choose if applicable." />,
    );
    const document = new DOMParser().parseFromString(markup, "text/html");
    const checkbox = document.querySelector("input");
    expect(checkbox?.type).toBe("checkbox");
    expect(document.querySelector("label")?.htmlFor).toBe(checkbox?.id);
    expect(checkbox?.getAttribute("aria-describedby")).toBe(
      document.querySelector("p")?.id,
    );
    expect(document.querySelector(".ui-required-marker")?.textContent).toBe(
      "*",
    );
  });
});
