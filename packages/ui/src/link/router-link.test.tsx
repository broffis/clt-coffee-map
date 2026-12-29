import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  Link as RouterLink,
  RouterProvider,
} from "@tanstack/react-router";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { linkClassName } from "./link.component";

describe("shared router link styling", () => {
  it("preserves TanStack navigation and modified-click behavior", async () => {
    const root = createRootRoute({ component: Outlet });
    const home = createRoute({
      getParentRoute: () => root,
      path: "/",
      component: () => (
        <RouterLink to="/destination" className={linkClassName}>
          Destination
        </RouterLink>
      ),
    });
    const destination = createRoute({
      getParentRoute: () => root,
      path: "/destination",
      component: () => <h1>Destination page</h1>,
    });
    const history = createMemoryHistory({ initialEntries: ["/"] });
    const router = createRouter({
      routeTree: root.addChildren([home, destination]),
      history,
    });
    render(<RouterProvider router={router} />);

    const link = await screen.findByRole("link", { name: "Destination" });
    expect(link).toHaveAttribute("href", "/destination");
    expect(link).toHaveClass("ui-link");
    const modifiedClick = new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      ctrlKey: true,
    });
    const stopNativeNavigation = vi.fn((event: MouseEvent) => {
      expect(event.defaultPrevented).toBe(false);
      event.preventDefault();
    });
    document.addEventListener("click", stopNativeNavigation, { once: true });
    fireEvent(link, modifiedClick);
    expect(stopNativeNavigation).toHaveBeenCalledOnce();
    expect(history.location.pathname).toBe("/");

    fireEvent.click(link);
    expect(
      await screen.findByRole("heading", { name: "Destination page" }),
    ).toBeVisible();
    expect(history.location.pathname).toBe("/destination");
  });
});
