import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Button } from "../../../packages/ui/src";

describe("shared Button", () => {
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
});
