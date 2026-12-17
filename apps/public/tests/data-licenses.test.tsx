import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { DataLicenses } from "../src/routes/data-licenses";

it("provides data-source licenses and the Foursquare notice", () => {
  render(<DataLicenses />);

  expect(screen.getByRole("heading", { name: "Data licenses" })).toBeVisible();
  expect(
    screen.getByRole("link", { name: "Back to coffee shops" }),
  ).toHaveAttribute("href", "/");
  expect(
    screen.getByRole("link", { name: "CDLA Permissive 2.0" }),
  ).toHaveAttribute("href", "https://cdla.dev/permissive-2-0/");
  expect(
    screen.getByRole("link", { name: "Apache License 2.0" }),
  ).toHaveAttribute("href", "https://www.apache.org/licenses/LICENSE-2.0");
  expect(
    screen.getByRole("link", { name: "Foursquare notice" }),
  ).toHaveAttribute(
    "href",
    "https://opensource.foursquare.com/places-notice-txt/",
  );
  expect(
    screen.getByRole("link", { name: "OpenStreetMap copyright and license" }),
  ).toHaveAttribute("href", "https://www.openstreetmap.org/copyright");
});
