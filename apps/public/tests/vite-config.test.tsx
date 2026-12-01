import { afterEach, expect, it, vi } from "vitest";

const loadEnv = vi.hoisted(() => vi.fn());
vi.mock("vite", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vite")>()),
  loadEnv,
}));

import config from "../vite.config";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

it("loads private suggestion settings without overriding process values", () => {
  const settings = {
    SUGGESTIONS_MONGODB_URI: "mongodb://local.test",
    SUGGESTIONS_MONGODB_DB_NAME: "inbox",
    SUGGESTIONS_RATE_LIMIT_SECRET: "test-secret",
    SUGGESTIONS_TRUSTED_PROXY: "vercel",
  };
  for (const name of Object.keys(settings)) vi.stubEnv(name, undefined);
  vi.stubEnv("SUGGESTIONS_MONGODB_DB_NAME", "existing");
  loadEnv.mockReturnValue(settings);
  if (typeof config !== "function") throw new Error("Expected Vite config.");
  config({
    mode: "test",
    command: "serve",
    isSsrBuild: false,
    isPreview: false,
  });
  expect(process.env.SUGGESTIONS_MONGODB_URI).toBe(
    settings.SUGGESTIONS_MONGODB_URI,
  );
  expect(process.env.SUGGESTIONS_MONGODB_DB_NAME).toBe("existing");
  expect(process.env.SUGGESTIONS_RATE_LIMIT_SECRET).toBe(
    settings.SUGGESTIONS_RATE_LIMIT_SECRET,
  );
  expect(process.env.SUGGESTIONS_TRUSTED_PROXY).toBe(
    settings.SUGGESTIONS_TRUSTED_PROXY,
  );
});
