import { fireEvent, render, screen } from "@testing-library/react";
import { createRef, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { withSharedStyles } from "../../../../tests/shared-style-helper";
import { Select } from "./select.component";

function ControlledSelect({ onChange }: { onChange: (value: string) => void }) {
  const [value, setValue] = useState("cafe");
  return (
    <Select
      label="Type"
      value={value}
      onChange={(event) => {
        onChange(event.target.value);
        setValue(event.target.value);
      }}
    >
      <option value="cafe">Cafe</option>
      <option value="bakery">Bakery</option>
      <option value="closed" disabled>
        Closed
      </option>
    </Select>
  );
}

describe("Select", () => {
  it("uses the shared disabled appearance inside a disabled fieldset", () => {
    withSharedStyles(() => {
      render(
        <fieldset disabled>
          <Select label="Type">
            <option value="cafe">Cafe</option>
          </Select>
        </fieldset>,
      );
      const select = screen.getByRole("combobox", { name: "Type" });
      expect(select).toBeDisabled();
      expect(getComputedStyle(select).backgroundColor).toBe(
        "rgb(229, 229, 229)",
      );
      expect(getComputedStyle(select).opacity).toBe("0.25");
    });
  });

  it("renders a labeled native select with native props, options, and ref", () => {
    const ref = createRef<HTMLSelectElement>();
    const onBlur = vi.fn();
    render(
      <Select
        id="type"
        label="Type"
        name="type"
        required
        defaultValue="cafe"
        className="custom-select"
        ref={ref}
        onBlur={onBlur}
      >
        <option value="cafe">Cafe</option>
        <option value="bakery" disabled>
          Bakery
        </option>
      </Select>,
    );
    const select = screen.getByRole("combobox", { name: "Type" });
    expect(select).toHaveAttribute("id", "type");
    expect(select).toHaveAttribute("name", "type");
    expect(select).toBeRequired();
    expect(select).toHaveValue("cafe");
    expect(select).toHaveClass("ui-select", "custom-select");
    expect(screen.getByRole("option", { name: "Bakery" })).toBeDisabled();
    expect(ref.current).toBe(select);
    expect(screen.getByText("*").textContent).toBe("*");
    expect(screen.getByText("*")).toHaveAttribute("aria-hidden", "true");
    fireEvent.blur(select);
    expect(onBlur).toHaveBeenCalledOnce();
  });

  it("supports controlled selection and change callbacks", () => {
    const onChange = vi.fn();
    render(<ControlledSelect onChange={onChange} />);
    const select = screen.getByRole("combobox", { name: "Type" });
    expect(select.id).not.toBe("");
    fireEvent.change(select, { target: { value: "bakery" } });
    expect(onChange).toHaveBeenCalledWith("bakery");
    expect(select).toHaveValue("bakery");
  });

  it("combines descriptions and lets callers choose error announcements", () => {
    const { rerender } = render(
      <>
        <p id="context">Additional context.</p>
        <Select
          id="type"
          label="Type"
          aria-describedby="context"
          aria-required="true"
          helpText="Choose a type."
          error="Choose an available type."
          errorRole="alert"
          labelSuffix={<span>Additional label content</span>}
        >
          <option value="">Choose one</option>
        </Select>
      </>,
    );
    const select = screen.getByRole("combobox", { name: "Type" });
    expect(select).toBeRequired();
    expect(screen.getByText("*")).toHaveClass("ui-required-marker");
    expect(select).toHaveAttribute("aria-invalid", "true");
    expect(select).toHaveAccessibleDescription(
      "Additional context. Choose a type. Choose an available type.",
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Choose an available type.",
    );
    expect(screen.getByText("Additional label content")).toBeInTheDocument();

    rerender(
      <Select
        id="type"
        label="Type"
        aria-required="false"
        aria-invalid={false}
        helpText="Choose a type."
        error={false}
      >
        <option value="">Choose one</option>
      </Select>,
    );
    const updatedSelect = screen.getByRole("combobox", { name: "Type" });
    expect(updatedSelect).toHaveAttribute("aria-invalid", "false");
    expect(updatedSelect).toHaveAttribute("aria-describedby", "type-help");
    expect(screen.queryByText("*")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("leaves errors unannounced by default and ignores false help and errors", () => {
    const { rerender } = render(
      <Select label="Type" error="Choose a type.">
        <option value="">Choose one</option>
      </Select>,
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("combobox")).toHaveAttribute(
      "aria-invalid",
      "true",
    );

    rerender(
      <Select label="Type" helpText={false} error={false}>
        <option value="">Choose one</option>
      </Select>,
    );
    expect(screen.getByRole("combobox")).not.toHaveAttribute("aria-invalid");
    expect(screen.getByRole("combobox")).not.toHaveAttribute(
      "aria-describedby",
    );
  });

  it("shows its error as an error message", () => {
    render(
      <Select label="Type" error="Choose a type.">
        <option>Cafe</option>
      </Select>,
    );
    expect(screen.getByText("Choose a type.")).toHaveClass("ui-message--error");
  });

  it("preserves native multiple selection and server-rendered labels", () => {
    const markup = renderToStaticMarkup(
      <Select
        label="Types"
        multiple
        defaultValue={["cafe"]}
        helpText="Pick types."
      >
        <optgroup label="Available">
          <option value="cafe">Cafe</option>
          <option value="bakery">Bakery</option>
        </optgroup>
      </Select>,
    );
    const document = new DOMParser().parseFromString(markup, "text/html");
    const select = document.querySelector("select");
    expect(select?.multiple).toBe(true);
    expect(document.querySelector("label")?.htmlFor).toBe(select?.id);
    expect(select?.getAttribute("aria-describedby")).toBe(
      document.querySelector("p")?.id,
    );
    expect(document.querySelector("optgroup")?.label).toBe("Available");
    expect(document.querySelector("option")?.selected).toBe(true);
  });
});
