import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Directory } from "../src/routes/index";
import { ShopDetailContent } from "../src/routes/shops/$shopId";

// Keep production navigation on Link; this isolated test has no RouterProvider.
vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    Link: ({
      to,
      params,
      children,
    }: {
      to: string;
      params?: Record<string, string>;
      children: ReactNode;
    }) => {
      const href = Object.entries(params ?? {}).reduce(
        (path, [key, value]) => path.replace(`$${key}`, value),
        to,
      );
      return <a href={href}>{children}</a>;
    },
  };
});

describe("public application scaffold", () => {
  it("provides an account-free unavailable state", () => {
    render(<Directory data={{ ok: false, error: "unavailable" }} />, {
      container: document,
    });

    expect(
      screen.getByRole("heading", { name: "CLT Coffee Map" }),
    ).toBeVisible();
    expect(
      screen.getByText(/directory is temporarily unavailable/i),
    ).toHaveAttribute("role", "status");
    expect(
      screen.queryByRole("button", { name: /sign in/i }),
    ).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByText("Suggest a shop or correction", { selector: "summary" }),
    );
    expect(screen.getByRole("form", { name: "Suggestion" })).toBeVisible();
  });

  it("renders an empty directory", () => {
    render(<Directory data={{ ok: true, shops: [] }} />, {
      container: document,
    });

    expect(screen.getByText(/No published coffee shops/)).toBeVisible();
    fireEvent.click(
      screen.getByText("Suggest a shop or correction", { selector: "summary" }),
    );
    expect(screen.getByRole("form", { name: "Suggestion" })).toBeVisible();
  });

  it("renders published shops from the public projection", () => {
    render(
      <Directory
        data={{
          ok: true,
          shops: [
            {
              id: "shop-1",
              details: { name: "Published shop" },
              locations: [{ id: "location-1", shopId: "shop-1", details: {} }],
            },
          ],
        }}
      />,
      { container: document },
    );

    expect(screen.getByText("Published shop")).toBeVisible();
    expect(
      screen.getByRole("link", { name: "Published shop" }),
    ).toHaveAttribute("href", "/shops/shop-1");
    expect(screen.getByText("(1 location)")).toBeVisible();
    fireEvent.click(
      screen.getByText("Suggest a shop or correction", { selector: "summary" }),
    );
    expect(screen.getByRole("form", { name: "Suggestion" })).toBeVisible();
  });

  it("renders a published shop detail page", () => {
    render(
      <ShopDetailContent
        data={{
          ok: true,
          shop: {
            id: "shop-1",
            details: { name: "Published shop" },
            locations: [
              {
                id: "location-1",
                shopId: "shop-1",
                details: { type: "cafe", cityId: "charlotte" },
              },
            ],
          },
        }}
      />,
      { container: document },
    );

    expect(
      screen.getByRole("heading", { name: "Published shop" }),
    ).toBeVisible();
    expect(screen.getByText("cafe charlotte")).toBeVisible();
    expect(
      screen.getByRole("link", { name: "Back to coffee shops" }),
    ).toHaveAttribute("href", "/");
  });

  it("keeps list and map filters consistent and preserves mobile-only shops", () => {
    render(
      <Directory
        data={{
          ok: true,
          shops: [
            {
              id: "shop-1",
              details: { name: "Uptown Coffee" },
              locations: [
                {
                  id: "location-1",
                  shopId: "shop-1",
                  details: {
                    neighborhoodId: "Uptown",
                    type: "cafe",
                    coordinates: { latitude: 35.2271, longitude: -80.8431 },
                  },
                },
              ],
            },
            {
              id: "shop-2",
              details: { name: "Mobile Beans" },
              locations: [
                {
                  id: "location-2",
                  shopId: "shop-2",
                  details: { type: "mobile coffee" },
                },
              ],
            },
          ],
        }}
      />,
      { container: document },
    );

    expect(screen.getByText("Uptown Coffee")).toBeVisible();
    expect(screen.getByText("Mobile Beans")).toBeVisible();
    expect(screen.getByText("1 mapped locations")).toBeVisible();

    fireEvent.change(screen.getByLabelText("Search"), {
      target: { value: "mobile" },
    });
    expect(screen.queryByText("Uptown Coffee")).not.toBeInTheDocument();
    expect(screen.getByText("Mobile Beans")).toBeVisible();
    fireEvent.change(screen.getByLabelText("Search"), {
      target: { value: "" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Map" }));
    expect(screen.getByRole("button", { name: "Map" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByLabelText("Coffee shop discovery")).toHaveAttribute(
      "data-mobile-view",
      "map",
    );
    fireEvent.click(screen.getByRole("button", { name: "List" }));
    expect(screen.getByRole("button", { name: "List" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    fireEvent.change(screen.getByLabelText("Type"), {
      target: { value: "mobile coffee" },
    });

    expect(screen.queryByText("Uptown Coffee")).not.toBeInTheDocument();
    expect(screen.getByText("Mobile Beans")).toBeVisible();
    expect(
      screen.getByText(/No filtered shops have fixed coordinates/),
    ).toBeVisible();
  });

  it("renders detail unavailable and fallback public values", () => {
    render(<ShopDetailContent data={{ ok: false, error: "not-found" }} />, {
      container: document,
    });
    expect(
      screen.getByRole("heading", { name: "Shop not found" }),
    ).toBeVisible();

    render(
      <ShopDetailContent
        data={{
          ok: true,
          shop: {
            id: "shop-2",
            details: {},
            locations: [
              { id: "location-2", shopId: "shop-2", details: {} },
              { id: "location-3", shopId: "shop-2", details: {} },
            ],
          },
        }}
      />,
      { container: document },
    );
    expect(
      screen.getByRole("heading", { name: "Unnamed coffee shop" }),
    ).toBeVisible();
    expect(screen.getByText("2 locations")).toBeVisible();
    expect(screen.getAllByText("Coffee shop")).toHaveLength(2);
  });

  describe("shop photos", () => {
    const shop = {
      id: "shop-1",
      details: {
        name: "Photo Shop",
        photos: [
          {
            id: "p1",
            alt: "Front counter",
            variants: [
              { width: 480, height: 320, key: "photos/p1/480.webp" },
              { width: 960, height: 640, key: "photos/p1/960.webp" },
            ],
          },
        ],
      },
      locations: [{ id: "location-1", shopId: "shop-1", details: {} }],
    };

    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it("uses a decorative local fallback in a directory card without a published photo", () => {
      vi.stubEnv("VITE_PUBLIC_PHOTO_BASE_URL", "");
      const { container } = render(
        <Directory data={{ ok: true, shops: [shop] }} />,
      );
      const image = container.querySelector(".shop-card img");
      expect(image).toHaveAttribute("alt", "");
      expect(image?.getAttribute("src")).toContain("clt-coffee-map-logo");
      expect(image).not.toHaveAttribute("srcset");
    });

    it("shows a decorative Coffee Map logo when the shop has no photos", () => {
      vi.stubEnv("VITE_PUBLIC_PHOTO_BASE_URL", "https://photos.example.test");
      const { container } = render(
        <ShopDetailContent
          data={{
            ok: true,
            shop: { ...shop, details: { name: "Photo Shop" } },
          }}
        />,
      );
      const image = container.querySelector("img");
      expect(image).toHaveAttribute("alt", "");
      expect(image?.getAttribute("src")).toContain("clt-coffee-map-logo");
    });

    it("renders responsive images with alt text when delivery is configured", () => {
      vi.stubEnv("VITE_PUBLIC_PHOTO_BASE_URL", "https://photos.example.test");
      render(<ShopDetailContent data={{ ok: true, shop }} />, {
        container: document,
      });

      const image = screen.getByRole("img", { name: "Front counter" });
      expect(image).toHaveAttribute(
        "src",
        "https://photos.example.test/photos/p1/960.webp",
      );
      expect(image).toHaveAttribute(
        "srcset",
        "https://photos.example.test/photos/p1/480.webp 480w, https://photos.example.test/photos/p1/960.webp 960w",
      );
      expect(image).toHaveAttribute("width", "960");
      expect(image).toHaveAttribute("height", "640");
      expect(image).toHaveAttribute("loading", "lazy");
    });

    it("shows the first published photo in the directory card", () => {
      vi.stubEnv("VITE_PUBLIC_PHOTO_BASE_URL", "https://photos.example.test");
      render(
        <Directory
          data={{
            ok: true,
            shops: [shop],
          }}
        />,
        { container: document },
      );

      expect(
        screen.getAllByRole("img", { name: "Front counter" }),
      ).toHaveLength(1);
    });

    it("replaces a failed published directory image with the decorative fallback", () => {
      vi.stubEnv("VITE_PUBLIC_PHOTO_BASE_URL", "https://photos.example.test");
      render(<Directory data={{ ok: true, shops: [shop] }} />);
      const image = screen.getByRole("img", { name: "Front counter" });
      fireEvent.error(image);
      expect(image.getAttribute("src")).toContain("clt-coffee-map-logo");
      expect(image).not.toHaveAttribute("srcset");
      expect(image).toHaveAttribute("alt", "");
    });

    it("uses the selected logo instead of the first photo in the directory", () => {
      vi.stubEnv("VITE_PUBLIC_PHOTO_BASE_URL", "https://photos.example.test");
      render(
        <Directory
          data={{
            ok: true,
            shops: [
              {
                ...shop,
                details: {
                  ...shop.details,
                  logoPhotoId: "p2",
                  photos: [
                    ...shop.details.photos,
                    {
                      id: "p2",
                      alt: "Company logo",
                      variants: [
                        { width: 480, height: 320, key: "photos/p2/480.webp" },
                      ],
                    },
                  ],
                },
              },
            ],
          }}
        />,
        { container: document },
      );
      expect(screen.getByRole("img", { name: "Company logo" })).toBeVisible();
      expect(screen.queryByRole("img", { name: "Front counter" })).toBeNull();
    });

    it("shows the fallback and keeps details when delivery is not configured", () => {
      vi.stubEnv("VITE_PUBLIC_PHOTO_BASE_URL", "");
      const { container } = render(
        <ShopDetailContent data={{ ok: true, shop }} />,
        {
          container: document,
        },
      );

      expect(screen.queryByRole("img")).not.toBeInTheDocument();
      expect(container.querySelector("img")?.getAttribute("src")).toContain(
        "clt-coffee-map-logo",
      );
      expect(screen.getByRole("heading", { name: "Photo Shop" })).toBeVisible();
    });
  });
});
