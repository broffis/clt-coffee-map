import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BulkPublication } from "../src/editor/BulkPublication";

describe("bulk publication controls", () => {
  it("previews all records and requires confirmation before applying", async () => {
    const request = vi.fn(async () => ({
      ok: true as const,
      shopCount: 1,
      locationCount: 1,
      shops: [{ id: "s1", name: "Bean" }],
      locations: [{ id: "l1", shopId: "s1" }],
      issues: [],
      token: "a".repeat(64),
    }));
    const refresh = vi.fn(async () => {});
    render(<BulkPublication request={request} refresh={refresh} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Preview publish all" }),
    );
    expect(
      await screen.findByText(/1 shop snapshots.*1 location snapshots/),
    ).toBeVisible();
    expect(request).toHaveBeenCalledWith("publish", "preview", undefined);
    expect(request).toHaveBeenCalledTimes(1);
    fireEvent.click(
      screen.getByRole("button", { name: "Confirm publish all" }),
    );
    await waitFor(() =>
      expect(request).toHaveBeenCalledWith("publish", "apply", "a".repeat(64)),
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Bulk publication completed",
    );
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("shows invalid drafts without allowing changes", async () => {
    const request = vi.fn(async () => ({
      ok: false as const,
      message: "Invalid drafts; nothing was changed.",
      issues: ["Shop s1: name required."],
    }));
    render(<BulkPublication request={request} refresh={async () => {}} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Preview publish all" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Shop s1: name required.",
    );
    expect(
      screen.queryByRole("button", { name: "Confirm publish all" }),
    ).not.toBeInTheDocument();
  });

  it("can cancel an unpublish preview without applying it", async () => {
    const request = vi.fn(async () => ({
      ok: true as const,
      shopCount: 0,
      locationCount: 1,
      shops: [],
      locations: [{ id: "l1", shopId: "s1" }],
      issues: [],
      token: "b".repeat(64),
    }));
    render(<BulkPublication request={request} refresh={async () => {}} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Preview unpublish all" }),
    );
    expect(
      await screen.findByRole("button", { name: "Confirm unpublish all" }),
    ).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(
      screen.queryByRole("button", { name: "Confirm unpublish all" }),
    ).not.toBeInTheDocument();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("refreshes and warns when an apply outcome is uncertain", async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        shopCount: 1,
        locationCount: 0,
        shops: [{ id: "s1", name: "Bean" }],
        locations: [],
        issues: [],
        token: "a".repeat(64),
      })
      .mockResolvedValueOnce({
        ok: false,
        message: "The bulk outcome is uncertain.",
      });
    const refresh = vi.fn(async () => {});
    render(<BulkPublication request={request} refresh={refresh} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Preview publish all" }),
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Confirm publish all" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("uncertain");
    expect(refresh).toHaveBeenCalledWith("The bulk outcome is uncertain.");
    expect(
      screen.queryByRole("button", { name: "Confirm publish all" }),
    ).not.toBeInTheDocument();
  });
});
