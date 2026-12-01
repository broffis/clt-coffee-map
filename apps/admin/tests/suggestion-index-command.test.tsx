import { beforeEach, describe, expect, it, vi } from "vitest";
import { runSuggestionIndexCommand } from "../scripts/setup-suggestion-indexes";

const mocks = vi.hoisted(() => ({
  connect: vi.fn(),
  close: vi.fn(),
  setup: vi.fn(),
  question: vi.fn(),
  closePrompt: vi.fn(),
  stdin: { isTTY: true },
  stdout: { isTTY: true },
}));

vi.mock("node:process", () => ({ stdin: mocks.stdin, stdout: mocks.stdout }));
vi.mock("node:readline/promises", () => ({
  createInterface: () => ({
    question: mocks.question,
    close: mocks.closePrompt,
  }),
}));
vi.mock("mongodb", () => ({
  MongoClient: class {
    connect = mocks.connect;
    close = mocks.close;
    db() {
      return { collection: (name: string) => ({ name }) };
    }
  },
}));
vi.mock("../src/suggestions/suggestion-indexes.ts", () => ({
  setupSuggestionIndexes: mocks.setup,
}));

const env = {
  SUGGESTIONS_SETUP_MONGODB_URI: "mongodb://private.example.test",
  SUGGESTIONS_SETUP_MONGODB_DB_NAME: "inbox_test",
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.stdin.isTTY = true;
  mocks.stdout.isTTY = true;
  mocks.connect.mockResolvedValue(undefined);
  mocks.close.mockResolvedValue(undefined);
  mocks.setup.mockResolvedValue(undefined);
  vi.spyOn(console, "log").mockImplementation(() => undefined);
});

describe("suggestion index setup command", () => {
  it("preflights without creating indexes by default", async () => {
    await runSuggestionIndexCommand([], env);
    expect(mocks.setup).toHaveBeenCalledWith(
      { name: "visitorSuggestions" },
      { name: "suggestionRateLimits" },
      { apply: false },
    );
    expect(mocks.question).not.toHaveBeenCalled();
    expect(mocks.close).toHaveBeenCalledOnce();
  });

  it("requires interactive confirmation of the target before applying", async () => {
    mocks.question.mockResolvedValueOnce("inbox_test");
    await runSuggestionIndexCommand(["--apply"], env);
    expect(mocks.setup).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      { apply: true },
    );
    expect(mocks.closePrompt).toHaveBeenCalledOnce();
  });

  it("never connects when confirmation is wrong or noninteractive", async () => {
    mocks.question.mockResolvedValueOnce("wrong");
    await expect(runSuggestionIndexCommand(["--apply"], env)).rejects.toThrow();
    expect(mocks.connect).not.toHaveBeenCalled();
    mocks.stdin.isTTY = false;
    await expect(runSuggestionIndexCommand(["--apply"], env)).rejects.toThrow();
    expect(mocks.connect).not.toHaveBeenCalled();
  });
});
