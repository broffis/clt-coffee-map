import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",
    include: ["apps/*/tests/**/*.test.tsx", "packages/*/src/**/*.test.tsx"],
    setupFiles: ["./tests/setup.ts"],
    env: {
      NODE_ENV: "test",
    },
    coverage: {
      provider: "v8",
      include: ["apps/*/src/**/*.{ts,tsx}", "packages/*/src/**/*.{ts,tsx}"],
      exclude: [
        "**/routeTree.gen.ts",
        "**/*.d.ts",
        "**/*.test.{ts,tsx}",
        "**/*.stories.{ts,tsx}",
      ],
      reporter: ["text", "lcov", "json-summary"],
      thresholds: {
        branches: 90,
      },
    },
  },
});
