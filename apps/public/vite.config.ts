import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { discoveryPreview } from "./preview/vite-preview.ts";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  for (const name of [
    "MONGODB_URI",
    "MONGODB_DB_NAME",
    "SUGGESTIONS_MONGODB_URI",
    "SUGGESTIONS_MONGODB_DB_NAME",
    "SUGGESTIONS_RATE_LIMIT_SECRET",
    "SUGGESTIONS_TRUSTED_PROXY",
  ]) {
    if (env[name] !== undefined) {
      process.env[name] ??= env[name];
    }
  }
  return {
    publicDir: "../../static",
    plugins: [
      discoveryPreview(),
      tailwindcss(),
      tanstackStart({
        prerender: {
          enabled: true,
          autoStaticPathsDiscovery: false,
          crawlLinks: false,
          retryCount: 0,
          failOnError: true,
        },
        pages: [
          { path: "/", prerender: { enabled: true } },
          { path: "/data-licenses", prerender: { enabled: true } },
        ],
      }),
      viteReact(),
    ],
  };
});
