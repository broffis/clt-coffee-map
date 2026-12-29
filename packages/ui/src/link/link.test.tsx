import { fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Link } from "./link.component";

describe("shared Link", () => {
  it("renders a real anchor with native attributes and shared styling", () => {
    render(
      <Link
        href="https://example.com/"
        target="_blank"
        rel="noreferrer"
        className="website"
      >
        Visit website
      </Link>,
    );

    const link = screen.getByRole("link", { name: "Visit website" });
    expect(link).toHaveAttribute("href", "https://example.com/");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noreferrer");
    expect(link).toHaveClass("ui-link", "website");
  });

  it("forwards the anchor ref and click and keyboard events", () => {
    const ref = createRef<HTMLAnchorElement>();
    const onClick = vi.fn((event) => event.preventDefault());
    const onKeyDown = vi.fn();
    render(
      <Link href="/example" ref={ref} onClick={onClick} onKeyDown={onKeyDown}>
        Example
      </Link>,
    );

    const link = screen.getByRole("link", { name: "Example" });
    expect(ref.current).toBe(link);
    fireEvent.keyDown(link, { key: "Enter" });
    fireEvent.click(link, { ctrlKey: true });
    expect(onKeyDown).toHaveBeenCalledOnce();
    expect(onClick).toHaveBeenCalledOnce();
    expect(onClick.mock.calls[0][0].ctrlKey).toBe(true);
  });

  it("renders its destination during server rendering", () => {
    expect(
      renderToStaticMarkup(<Link href="/example">Example</Link>),
    ).toContain('href="/example"');
  });
});
