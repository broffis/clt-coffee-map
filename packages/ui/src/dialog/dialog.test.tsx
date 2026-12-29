import { fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { withSharedStyles } from "../../../../tests/shared-style-helper";
import { Dialog } from "./dialog.component";

function outsideAndInside(dialog: HTMLElement) {
  vi.spyOn(dialog, "getBoundingClientRect").mockReturnValue(
    new DOMRect(100, 100, 400, 400),
  );
  return {
    inside: () => fireEvent.click(dialog, { clientX: 200, clientY: 200 }),
    outside: () => fireEvent.click(dialog, { clientX: 10, clientY: 10 }),
  };
}

function cancel(dialog: HTMLElement) {
  fireEvent(dialog, new Event("cancel", { bubbles: true, cancelable: true }));
}

describe("Dialog", () => {
  it("opens as a named modal with caller content, actions, props and ref", () => {
    const showModal = vi.spyOn(HTMLDialogElement.prototype, "showModal");
    const ref = createRef<HTMLDialogElement>();
    render(
      <Dialog
        title="Edit shop"
        onClose={() => {}}
        className="custom"
        data-testid="editor"
        ref={ref}
        actions={<button type="button">Apply</button>}
      >
        <input aria-label="Shop name" />
      </Dialog>,
    );
    const dialog = screen.getByRole("dialog", { name: "Edit shop" });
    expect(showModal).toHaveBeenCalledOnce();
    expect(dialog).toHaveClass("ui-dialog", "custom");
    expect(dialog).toHaveAttribute("data-testid", "editor");
    expect(ref.current).toBe(dialog);
    expect(dialog).toContainElement(screen.getByLabelText("Shop name"));
    expect(dialog).toContainElement(
      screen.getByRole("button", { name: "Apply" }),
    );
  });

  it("shows an X icon on a Close button that keeps its accessible name", () => {
    render(
      <Dialog title="Edit shop" onClose={() => {}}>
        Content
      </Dialog>,
    );
    const close = screen.getByRole("button", { name: "Close" });
    expect(close).toHaveTextContent("");
    expect(close.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("closes while still in the document so focus can be restored", () => {
    const connected: boolean[] = [];
    vi.spyOn(HTMLDialogElement.prototype, "close").mockImplementation(function (
      this: HTMLDialogElement,
    ) {
      connected.push(this.isConnected);
    });
    const { unmount } = render(
      <Dialog title="Edit shop" onClose={() => {}}>
        Content
      </Dialog>,
    );
    unmount();
    expect(connected).toEqual([true]);
  });

  it("requests dismissal from Close, Escape, cancel and the backdrop", () => {
    const onClose = vi.fn();
    render(
      <Dialog title="Edit shop" onClose={onClose}>
        <input aria-label="Shop name" />
      </Dialog>,
    );
    const dialog = screen.getByRole("dialog");
    const click = outsideAndInside(dialog);
    click.inside();
    fireEvent.click(screen.getByLabelText("Shop name"));
    fireEvent.keyDown(dialog, { key: "Enter" });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.keyDown(dialog, { key: "Escape" });
    cancel(dialog);
    click.outside();
    expect(onClose).toHaveBeenCalledTimes(4);
  });

  it("prevents every dismissal while busy", () => {
    const onClose = vi.fn();
    render(
      <Dialog title="Edit shop" onClose={onClose} busy>
        Content
      </Dialog>,
    );
    const dialog = screen.getByRole("dialog");
    expect(screen.getByRole("button", { name: "Close" })).toBeDisabled();
    expect(fireEvent.keyDown(dialog, { key: "Escape" })).toBe(false);
    cancel(dialog);
    outsideAndInside(dialog).outside();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("calls caller handlers first and lets them cancel dismissal", () => {
    const onClose = vi.fn();
    const handlers = {
      onClick: vi.fn((event) => event.preventDefault()),
      onKeyDown: vi.fn((event) => event.preventDefault()),
      onCancel: vi.fn((event) => event.preventDefault()),
    };
    render(
      <Dialog title="Edit shop" onClose={onClose} {...handlers}>
        Content
      </Dialog>,
    );
    const dialog = screen.getByRole("dialog");
    outsideAndInside(dialog).outside();
    fireEvent.keyDown(dialog, { key: "Escape" });
    cancel(dialog);
    for (const handler of Object.values(handlers)) {
      expect(handler).toHaveBeenCalledOnce();
    }
    expect(onClose).not.toHaveBeenCalled();
  });

  it("omits the actions footer when there are no actions", () => {
    render(
      <Dialog title="Notice" onClose={() => {}}>
        Content
      </Dialog>,
    );
    expect(document.querySelector("footer")).not.toBeInTheDocument();
  });

  it("applies the shared dialog appearance", () => {
    withSharedStyles(() => {
      render(
        <Dialog title="Edit shop" onClose={() => {}}>
          Content
        </Dialog>,
      );
      const style = getComputedStyle(screen.getByRole("dialog"));
      expect(style.backgroundColor).toBe("rgb(255, 255, 255)");
      expect(style.padding).toBe("20px");
    });
  });

  it("renders closed markup on the server", () => {
    const markup = renderToStaticMarkup(
      <Dialog title="Edit shop" onClose={() => {}}>
        Content
      </Dialog>,
    );
    const document = new DOMParser().parseFromString(markup, "text/html");
    const dialog = document.querySelector("dialog");
    expect(dialog?.hasAttribute("open")).toBe(false);
    expect(document.querySelector("h2")?.textContent).toBe("Edit shop");
  });
});
