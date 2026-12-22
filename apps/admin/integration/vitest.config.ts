import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["apps/admin/integration/**/*.test.ts"],
    hookTimeout: 60000,
    testTimeout: 30000,
  },
});
