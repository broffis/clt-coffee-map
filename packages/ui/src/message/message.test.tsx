import { render, screen } from "@testing-library/react";
import { createRef } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Message } from "./message.component";

describe("Message", () => {
  it("renders a paragraph with native props and ref, without a live role", () => {
    const ref = createRef<HTMLParagraphElement>();
    render(
      <Message id="note" className="custom" ref={ref}>
        Loading
      </Message>,
    );
    const message = screen.getByText("Loading");
    expect(message.tagName).toBe("P");
    expect(message).toHaveAttribute("id", "note");
    expect(message).toHaveClass("ui-message", "ui-message--neutral", "custom");
    expect(message).not.toHaveAttribute("role");
    expect(ref.current).toBe(message);
  });

  it("leaves announcement to the caller for every tone", () => {
    render(
      <>
        <Message tone="error">Not announced</Message>
        <Message tone="success" role="status">
          Saved
        </Message>
      </>,
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Saved");
  });

  it("colors error and success tones", () => {
    render(
      <>
        <Message tone="error">Failed</Message>
        <Message tone="success">Saved</Message>
      </>,
    );
    expect(screen.getByText("Failed")).toHaveClass("ui-message--error");
    expect(screen.getByText("Saved")).toHaveClass("ui-message--success");
  });

  it("renders on the server", () => {
    expect(renderToStaticMarkup(<Message tone="error">Failed</Message>)).toBe(
      '<p class="ui-message ui-message--error">Failed</p>',
    );
  });
});
