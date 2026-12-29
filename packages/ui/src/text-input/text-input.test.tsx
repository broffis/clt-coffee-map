import { fireEvent, render, screen } from "@testing-library/react";
import { createRef, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { withSharedStyles } from "../../../../tests/shared-style-helper";
import { TextInput } from "./text-input.component";

function ControlledInput({ onChange }: { onChange: (value: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <TextInput
      label="Shop name"
      value={value}
      onChange={(event) => {
        onChange(event.target.value);
        setValue(event.target.value);
      }}
    />
  );
}

describe("TextInput", () => {
  it("uses the shared disabled appearance inside a disabled fieldset", () => {
    withSharedStyles(() => {
      render(
        <fieldset disabled>
          <TextInput label="Shop name" />
        </fieldset>,
      );
      const input = screen.getByRole("textbox", { name: "Shop name" });
      expect(input).toBeDisabled();
      expect(getComputedStyle(input).backgroundColor).toBe(
        "rgb(229, 229, 229)",
      );
      expect(getComputedStyle(input).opacity).toBe("0.25");
    });
  });

  it("shows a required marker for native and ARIA required fields only", () => {
    const { rerender } = render(<TextInput label="Shop name" required />);
    const marker = screen.getByText("*");
    expect(marker).toHaveClass("ui-required-marker");
    expect(marker.textContent).toBe("*");
    expect(marker).toHaveAttribute("aria-hidden", "true");
    expect(marker.previousElementSibling).toHaveAttribute(
      "for",
      screen.getByRole("textbox", { name: "Shop name" }).id,
    );
    expect(screen.getByRole("textbox", { name: "Shop name" })).toBeRequired();

    rerender(<TextInput label="Shop name" aria-required="true" />);
    expect(screen.getByText("*")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Shop name" })).toBeRequired();

    rerender(<TextInput label="Shop name" aria-required="false" />);
    expect(screen.queryByText("*")).not.toBeInTheDocument();
  });

  it("renders a labeled native input with forwarded props and ref", () => {
    const ref = createRef<HTMLInputElement>();
    const onBlur = vi.fn();
    render(
      <TextInput
        id="shop-name"
        label="Shop name"
        name="name"
        required
        maxLength={120}
        defaultValue="Coffee"
        className="custom-input"
        ref={ref}
        onBlur={onBlur}
      />,
    );

    const input = screen.getByRole("textbox", { name: "Shop name" });
    expect(input).toHaveAttribute("id", "shop-name");
    expect(input).toHaveAttribute("name", "name");
    expect(input).toHaveAttribute("maxlength", "120");
    expect(input).toBeRequired();
    expect(input).toHaveValue("Coffee");
    expect(input).toHaveClass("ui-text-input", "custom-input");
    expect(ref.current).toBe(input);
    fireEvent.blur(input);
    expect(onBlur).toHaveBeenCalledOnce();
  });

  it("supports controlled input and change callbacks", () => {
    const onChange = vi.fn();
    render(<ControlledInput onChange={onChange} />);
    const input = screen.getByRole("textbox", { name: "Shop name" });
    fireEvent.change(input, { target: { value: "Cafe" } });
    expect(onChange).toHaveBeenCalledWith("Cafe");
    expect(input).toHaveValue("Cafe");
    expect(input.id).not.toBe("");
  });

  it("combines help, error, and caller descriptions without forcing alerts", () => {
    render(
      <>
        <p id="external-help">Additional context</p>
        <TextInput
          id="shop-name"
          label="Shop name"
          aria-describedby="external-help"
          helpText="Use the public name."
          error="Enter a shop name."
        />
      </>,
    );

    const input = screen.getByRole("textbox", { name: "Shop name" });
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute(
      "aria-describedby",
      "external-help shop-name-help shop-name-error",
    );
    expect(input).toHaveAccessibleDescription(
      "Additional context Use the public name. Enter a shop name.",
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("lets callers announce errors and render adjacent content", () => {
    render(
      <TextInput
        id="shop-name"
        label="Shop name"
        labelSuffix={<span>Additional label content</span>}
        aria-required="true"
        error="Enter a shop name."
        errorRole="alert"
      />,
    );

    expect(screen.getByRole("textbox", { name: "Shop name" })).toBeRequired();
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a shop name.");
    expect(screen.getByText("Additional label content")).toBeInTheDocument();
  });

  it("removes stale error descriptions when validation clears", () => {
    const { rerender } = render(
      <TextInput
        id="shop-name"
        label="Shop name"
        helpText="Use the public name."
        error="Enter a shop name."
      />,
    );
    rerender(
      <TextInput
        id="shop-name"
        label="Shop name"
        helpText="Use the public name."
        aria-invalid={false}
      />,
    );

    const input = screen.getByRole("textbox", { name: "Shop name" });
    expect(input).toHaveAttribute("aria-invalid", "false");
    expect(input).toHaveAttribute("aria-describedby", "shop-name-help");
    expect(screen.queryByText("Enter a shop name.")).not.toBeInTheDocument();
  });

  it("does not render help or mark the input invalid for false conditions", () => {
    render(<TextInput label="Shop name" helpText={false} error={false} />);

    const input = screen.getByRole("textbox", { name: "Shop name" });
    expect(input).not.toHaveAttribute("aria-invalid");
    expect(input).not.toHaveAttribute("aria-describedby");
  });

  it("shows its error as an error message", () => {
    render(<TextInput label="Shop name" error="Enter a shop name." />);
    expect(screen.getByText("Enter a shop name.")).toHaveClass(
      "ui-message--error",
    );
  });

  it("renders a labeled input and descriptions on the server", () => {
    const markup = renderToStaticMarkup(
      <TextInput label="Shop name" helpText="Use the public name." />,
    );
    const document = new DOMParser().parseFromString(markup, "text/html");
    const input = document.querySelector("input");
    const label = document.querySelector("label");
    const description = document.querySelector("p");
    expect(input?.id).toBeTruthy();
    expect(label?.htmlFor).toBe(input?.id);
    expect(input?.getAttribute("aria-describedby")).toBe(description?.id);
    expect(description?.textContent).toBe("Use the public name.");
  });
});
