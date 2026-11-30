import { createFileRoute } from "@tanstack/react-router";
import { handleSuggestionSubmission } from "../suggestions/suggestion-handler";
import { serverSuggestionDependencies } from "../suggestions/suggestion-server";

export const Route = createFileRoute("/api/suggestions")({
  server: {
    handlers: {
      POST: ({ request }) =>
        handleSuggestionSubmission(serverSuggestionDependencies, request),
    },
  },
});
