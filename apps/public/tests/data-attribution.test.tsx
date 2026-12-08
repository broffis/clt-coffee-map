import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DataAttribution } from "../src/data-attribution";

describe("data attribution", () => {
  it("provides visible source and license links", () => {
    render(<DataAttribution />);

    expect(
      screen.getByRole("link", { name: "OpenStreetMap contributors" }),
    ).toHaveAttribute("href", "https://www.openstreetmap.org/copyright");
    expect(
      screen.getByRole("link", { name: "Open Database License" }),
    ).toHaveAttribute("href", "https://opendatacommons.org/licenses/odbl/1-0/");
    expect(
      screen.getByRole("link", { name: "Overture Maps Foundation" }),
    ).toHaveAttribute("href", "https://overturemaps.org/");
    expect(screen.getByRole("link", { name: "Data licenses" })).toHaveAttribute(
      "href",
      "/data-licenses",
    );
  });
});
