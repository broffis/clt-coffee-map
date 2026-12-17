import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Modal } from "../src/components/Modal";

const showModal = vi.fn(function (this: HTMLDialogElement) {
  this.setAttribute("open", "");
});
const close = vi.fn(function (this: HTMLDialogElement) {
  this.removeAttribute("open");
});

beforeEach(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value: showModal,
  });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value: close,
  });
  showModal.mockClear();
  close.mockClear();
});

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
  Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
  vi.restoreAllMocks();
});

describe("Modal", () => {
  it("opens a labelled dialog and saves only when Save is clicked", () => {
    const onSave = vi.fn();
    const onClose = vi.fn();
    const { unmount } = render(
      <Modal title="Edit shop" onClose={onClose} onSave={onSave}>
        <input aria-label="Shop name" />
      </Modal>,
    );

    expect(showModal).toHaveBeenCalledOnce();
    expect(screen.getByRole("dialog", { name: "Edit shop" })).toBeVisible();
    fireEvent.change(screen.getByLabelText("Shop name"), {
      target: { value: "Changed" },
    });
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledOnce();
    expect(onClose).not.toHaveBeenCalled();
    unmount();
  });

  it("dismisses on outside click or Escape, but not clicks inside", () => {
    const onSave = vi.fn();
    const onClose = vi.fn();
    render(
      <Modal title="Edit shop" onClose={onClose} onSave={onSave}>
        <input aria-label="Shop name" />
      </Modal>,
    );
    const dialog = screen.getByRole("dialog", { name: "Edit shop" });
    vi.spyOn(dialog, "getBoundingClientRect").mockReturnValue({
      left: 100,
      right: 500,
      top: 100,
      bottom: 500,
      width: 400,
      height: 400,
      x: 100,
      y: 100,
      toJSON: () => ({}),
    });
    fireEvent.click(screen.getByLabelText("Shop name"));
    fireEvent.click(dialog, { clientX: 200, clientY: 200 });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(dialog, { clientX: 10, clientY: 10 });
    fireEvent(dialog, new Event("cancel", { bubbles: true, cancelable: true }));
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(3);
    expect(onSave).not.toHaveBeenCalled();
  });

  it("dismisses with the close button without saving", () => {
    const onSave = vi.fn();
    const onClose = vi.fn();
    render(
      <Modal title="Edit shop" onClose={onClose} onSave={onSave}>
        Content
      </Modal>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledOnce();
    expect(onSave).not.toHaveBeenCalled();
  });
});
