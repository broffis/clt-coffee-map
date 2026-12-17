import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ReviewedImport } from "../src/imports/ReviewedImport";

describe("reviewed import UI", () => {
  it("submits a selected file and reports the draft counts", async () => {
    const upload = vi
      .fn()
      .mockResolvedValue({ ok: true, shops: 1, locations: 2 });
    const onImported = vi.fn();
    render(<ReviewedImport upload={upload} onImported={onImported} />);
    const file = new File(["{}"], "preview.json", { type: "application/json" });
    fireEvent.change(screen.getByLabelText("Reviewed import JSON"), {
      target: { files: [file] },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Import unpublished drafts" }),
    );
    await waitFor(() => expect(upload).toHaveBeenCalledWith(file));
    expect(
      await screen.findByText(
        "Imported 1 shops and 2 locations as unpublished drafts.",
      ),
    ).toBeInTheDocument();
    expect(onImported).toHaveBeenCalledOnce();
  });

  it("reports failure without claiming an import", async () => {
    const upload = vi
      .fn()
      .mockResolvedValue({ ok: false, message: "Import failed." });
    const onImported = vi.fn();
    render(<ReviewedImport upload={upload} onImported={onImported} />);
    fireEvent.change(screen.getByLabelText("Reviewed import JSON"), {
      target: { files: [new File(["{}"], "preview.json")] },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Import unpublished drafts" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Import failed.",
    );
    expect(onImported).not.toHaveBeenCalled();
  });
});
