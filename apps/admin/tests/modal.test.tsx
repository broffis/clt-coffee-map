import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Modal } from "../src/components/Modal";

describe("Modal", () => {
  it("saves only when Save is clicked", () => {
    const onSave = vi.fn();
    const onClose = vi.fn();
    render(
      <Modal title="Edit shop" onClose={onClose} onSave={onSave}>
        <input aria-label="Shop name" />
      </Modal>,
    );

    expect(screen.getByRole("dialog", { name: "Edit shop" })).toBeVisible();
    fireEvent.change(screen.getByLabelText("Shop name"), {
      target: { value: "Changed" },
    });
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledOnce();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("submits the associated form and blocks actions while saving", () => {
    const onSubmit = vi.fn((event) => event.preventDefault());
    const modal = (busy: boolean) => (
      <Modal title="Edit shop" onClose={() => {}} formId="shop" busy={busy}>
        <form id="shop" onSubmit={onSubmit} />
      </Modal>
    );
    const { rerender } = render(modal(false));
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect(onSubmit).toHaveBeenCalledOnce();

    rerender(modal(true));
    expect(screen.getByRole("button", { name: "Saving..." })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Close" })).toBeDisabled();
  });
});
