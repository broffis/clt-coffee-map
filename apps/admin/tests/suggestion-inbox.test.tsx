import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SuggestionInbox } from "../src/suggestions/SuggestionInbox";

const record = {
  id: "s1",
  name: "Cafe One",
  details: "New cafe",
  email: "visitor@example.test",
  address: "1 Main Street",
  link: "https://example.test",
  createdAt: "2026-01-01T00:00:00.000Z",
  reviewedAt: null,
  reviewedBy: null,
  retained: false,
};

describe("private suggestion inbox", () => {
  it("loads only on request and shows private details without publishing", async () => {
    const load = vi.fn(async () => ({
      ok: true as const,
      suggestions: [record],
    }));
    const action = vi.fn();
    render(<SuggestionInbox load={load} action={action} />);
    expect(load).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /load inbox/i }));
    expect(await screen.findByText("Cafe One")).toBeVisible();
    expect(screen.getByText("Email: visitor@example.test")).toBeVisible();
    expect(screen.getByText("Address: 1 Main Street")).toBeVisible();
    expect(
      screen.queryByRole("button", { name: /publish/i }),
    ).not.toBeInTheDocument();
  });

  it("reviews and retains via the private action endpoint, then refreshes", async () => {
    const load = vi.fn(async () => ({
      ok: true as const,
      suggestions: [record],
    }));
    const action = vi.fn(async () => ({ ok: true as const }));
    render(<SuggestionInbox load={load} action={action} />);
    fireEvent.click(screen.getByRole("button", { name: /load inbox/i }));
    await screen.findByText("Cafe One");
    fireEvent.click(screen.getByRole("button", { name: /mark reviewed/i }));
    expect(await screen.findByText(/action saved/i)).toHaveClass(
      "ui-message--success",
    );
    expect(action).toHaveBeenCalledWith({ id: "s1", action: "review" });
    expect(load).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole("button", { name: /^retain$/i }));
    expect(action).toHaveBeenCalledWith({
      id: "s1",
      action: "retain",
      retained: true,
    });
  });

  it("requires explicit confirmation before deleting and reports failures", async () => {
    const load = vi.fn(async () => ({
      ok: true as const,
      suggestions: [record],
    }));
    const action = vi.fn(async () => ({
      ok: false as const,
      message: "Delete failed.",
    }));
    render(<SuggestionInbox load={load} action={action} />);
    fireEvent.click(screen.getByRole("button", { name: /load inbox/i }));
    const article = await screen.findByRole("article");
    fireEvent.click(within(article).getByRole("button", { name: /^delete$/i }));
    expect(action).not.toHaveBeenCalled();
    fireEvent.click(
      within(article).getByRole("button", { name: /confirm delete/i }),
    );
    expect(await screen.findByText("Delete failed.")).toHaveClass(
      "ui-message--error",
    );
    expect(action).toHaveBeenCalledWith({ id: "s1", action: "delete" });
    expect(screen.getByText("Cafe One")).toBeVisible();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /^delete$/i })).toHaveFocus(),
    );
  });

  it("keeps keyboard focus in the delete confirmation and restores it on cancel", async () => {
    const load = vi.fn(async () => ({
      ok: true as const,
      suggestions: [record],
    }));
    render(<SuggestionInbox load={load} action={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /load inbox/i }));
    await screen.findByText("Cafe One");
    fireEvent.click(screen.getByRole("button", { name: /^delete$/i }));
    expect(
      screen.getByRole("button", { name: /confirm delete/i }),
    ).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: /^cancel$/i }));
    expect(screen.getByRole("button", { name: /^delete$/i })).toHaveFocus();
  });

  it("returns focus to the inbox control after a confirmed deletion", async () => {
    const load = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, suggestions: [record] })
      .mockResolvedValueOnce({ ok: true, suggestions: [] });
    const action = vi.fn(async () => ({ ok: true as const }));
    render(<SuggestionInbox load={load} action={action} />);
    fireEvent.click(screen.getByRole("button", { name: /load inbox/i }));
    await screen.findByText("Cafe One");
    fireEvent.click(screen.getByRole("button", { name: /^delete$/i }));
    fireEvent.click(screen.getByRole("button", { name: /confirm delete/i }));
    await screen.findByText(/action saved/i);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /load inbox/i })).toHaveFocus(),
    );
  });
});
