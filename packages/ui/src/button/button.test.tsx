import { fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import { withSharedStyles } from "../../../../tests/shared-style-helper";
import { Button } from "./button.component";

describe("shared Button", () => {
  it("uses the shared disabled appearance without changing enabled buttons", () => {
    withSharedStyles(() => {
      render(
        <>
          <Button disabled>Save</Button>
          <Button>Cancel</Button>
        </>,
      );
      const button = screen.getByRole("button", { name: "Save" });
      expect(button).toBeDisabled();
      expect(getComputedStyle(button).backgroundColor).toBe(
        "rgb(229, 229, 229)",
      );
      expect(getComputedStyle(button).opacity).toBe("0.25");
      expect(
        getComputedStyle(screen.getByRole("button", { name: "Cancel" }))
          .opacity,
      ).not.toBe("0.25");
    });
  });

  it("defaults to a non-submitting button and forwards click handlers", () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Open editor</Button>);

    const button = screen.getByRole("button", { name: "Open editor" });
    expect(button).toHaveAttribute("type", "button");
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("keeps the shared style when a caller adds a class", () => {
    render(
      <Button className="layout-action" type="submit" disabled>
        Save
      </Button>,
    );

    const button = screen.getByRole("button", { name: "Save" });
    expect(button).toHaveClass("ui-button", "layout-action");
    expect(button).toHaveAttribute("type", "submit");
    expect(button).toBeDisabled();
  });

  it("forwards the button ref and keyboard events", () => {
    const ref = createRef<HTMLButtonElement>();
    const onKeyDown = vi.fn();
    render(
      <Button ref={ref} onKeyDown={onKeyDown}>
        Review
      </Button>,
    );

    const button = screen.getByRole("button", { name: "Review" });
    expect(ref.current).toBe(button);
    fireEvent.keyDown(button, { key: "Enter" });
    expect(onKeyDown).toHaveBeenCalledOnce();
  });
});
