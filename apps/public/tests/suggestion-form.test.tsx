import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SuggestionForm } from "../src/suggestions/SuggestionForm";
import { submitSuggestionRequest } from "../src/suggestions/suggestion-client";
import {
  handleSuggestionSubmission,
  SubmissionUnavailable,
} from "../src/suggestions/suggestion-handler";

describe("visitor suggestion form", () => {
  it("explains required markers and marks the email field", () => {
    render(<SuggestionForm submit={vi.fn()} />);
    expect(screen.getByText("Required fields", { exact: false })).toBeVisible();
    const email = screen.getByRole("textbox", { name: "Follow-up email" });
    expect(email).toBeRequired();
    const marker = document.querySelector(
      'label[for="suggestion-email"] + .ui-required-marker',
    );
    expect(marker).toHaveTextContent("*");
    expect(marker).toHaveAttribute("aria-hidden", "true");
  });

  it("explains retention and validates required fields before submission", async () => {
    const submit = vi.fn();
    render(<SuggestionForm submit={submit} />);

    expect(screen.getByText(/eligible for deletion 30 days/i)).toBeVisible();
    expect(screen.getByRole("form", { name: /suggestion/i })).toHaveAttribute(
      "method",
      "post",
    );
    expect(screen.getByRole("form", { name: /suggestion/i })).toHaveAttribute(
      "action",
      "/api/suggestions",
    );
    fireEvent.submit(screen.getByRole("form", { name: /suggestion/i }));
    expect(screen.getByText(/enter a shop name/i)).toBeVisible();
    expect(screen.getByText(/enter details/i)).toBeVisible();
    expect(screen.getByText(/valid email/i)).toHaveClass("ui-message--error");
    expect(submit).not.toHaveBeenCalled();
  });

  it("focuses the first invalid field and associates its error", () => {
    render(<SuggestionForm submit={vi.fn()} />);
    fireEvent.submit(screen.getByRole("form", { name: /suggestion/i }));
    const name = screen.getByLabelText(/shop name/i);
    expect(name).toHaveFocus();
    expect(name).toHaveAccessibleDescription(
      "Enter a shop name of at most 120 characters.",
    );

    fireEvent.change(name, { target: { value: "Cafe One" } });
    fireEvent.submit(screen.getByRole("form", { name: /suggestion/i }));
    expect(screen.getByLabelText(/details/i)).toHaveFocus();
  });

  it("announces an invalid optional address", () => {
    render(<SuggestionForm submit={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/shop name/i), {
      target: { value: "Cafe One" },
    });
    fireEvent.change(screen.getByLabelText(/details/i), {
      target: { value: "A new cafe" },
    });
    fireEvent.change(screen.getByLabelText(/email/i), {
      target: { value: "visitor@example.test" },
    });
    const address = screen.getByLabelText(/address/i);
    fireEvent.change(address, { target: { value: "x".repeat(301) } });
    fireEvent.submit(screen.getByRole("form", { name: /suggestion/i }));
    expect(address).toHaveFocus();
    expect(address).toHaveAccessibleDescription(
      "Enter an address of at most 300 characters.",
    );
  });

  it("submits a suggestion and reports success only after confirmation", async () => {
    const submit = vi.fn(async () => ({ ok: true as const }));
    render(<SuggestionForm submit={submit} />);
    fireEvent.change(screen.getByLabelText(/shop name/i), {
      target: { value: "Cafe One" },
    });
    fireEvent.change(screen.getByLabelText(/details/i), {
      target: { value: "A new cafe" },
    });
    fireEvent.change(screen.getByLabelText(/email/i), {
      target: { value: "visitor@example.test" },
    });
    fireEvent.submit(screen.getByRole("form", { name: /suggestion/i }));
    expect(await screen.findByText(/saved for review/i)).toHaveClass(
      "ui-message--success",
    );
    expect(submit).toHaveBeenCalledWith({
      name: "Cafe One",
      details: "A new cafe",
      email: "visitor@example.test",
      address: null,
      link: null,
      company: "",
    });
  });

  it("retains input and shows submission failures", async () => {
    const submit = vi.fn(async () => ({
      ok: false as const,
      message: "Too many attempts. Try again later.",
    }));
    render(<SuggestionForm submit={submit} />);
    fireEvent.change(screen.getByLabelText(/shop name/i), {
      target: { value: "Cafe One" },
    });
    fireEvent.change(screen.getByLabelText(/details/i), {
      target: { value: "A new cafe" },
    });
    fireEvent.change(screen.getByLabelText(/email/i), {
      target: { value: "visitor@example.test" },
    });
    fireEvent.submit(screen.getByRole("form", { name: /suggestion/i }));
    expect(await screen.findByText(/too many attempts/i)).toHaveClass(
      "ui-message--error",
    );
    expect(screen.getByLabelText(/shop name/i)).toHaveValue("Cafe One");
    expect(screen.queryByText(/saved for review/i)).not.toBeInTheDocument();
  });

  it("does not claim success when the submission handler cannot persist", async () => {
    const save = vi.fn(async () => {
      throw new SubmissionUnavailable();
    });
    const request: typeof fetch = async (input, init) =>
      handleSuggestionSubmission(
        {
          identify: () => "test-client",
          limit: async () => true,
          save,
          now: () => new Date("2026-01-01T00:00:00Z"),
          newId: () => "test-id",
        },
        new Request(new URL(String(input), "https://example.test"), init),
      );
    render(
      <SuggestionForm
        submit={(input) => submitSuggestionRequest(input, request)}
      />,
    );
    fireEvent.change(screen.getByLabelText(/shop name/i), {
      target: { value: "Cafe One" },
    });
    fireEvent.change(screen.getByLabelText(/details/i), {
      target: { value: "A new cafe" },
    });
    fireEvent.change(screen.getByLabelText(/email/i), {
      target: { value: "visitor@example.test" },
    });
    fireEvent.submit(screen.getByRole("form", { name: /suggestion/i }));
    expect(await screen.findByText(/could not be sent/i)).toBeVisible();
    expect(save).toHaveBeenCalledOnce();
    expect(screen.queryByText(/saved for review/i)).not.toBeInTheDocument();
  });
});
