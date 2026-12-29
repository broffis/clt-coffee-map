import {
  createRootRoute,
  HeadContent,
  Outlet,
  Scripts,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { DataAttribution } from "../data-attribution";
import "../styles.css";
import "@clt-coffee/ui/styles.css";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "CLT Coffee Map" },
      { name: "theme-color", content: "#5b351f" },
    ],
    links: [{ rel: "manifest", href: "/site.webmanifest" }],
  }),
  component: Outlet,
  shellComponent: RootDocument,
});

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <DataAttribution />
        <Scripts />
      </body>
    </html>
  );
}
