import { createFileRoute } from "@tanstack/react-router";
import { clerkSessionVerifier } from "../authentication/clerk-server";
import { serverAccessReader } from "../persistence/access-server";
import {
  handleSuggestionAction,
  handleSuggestionList,
} from "../suggestions/suggestion-handler";
import { serverSuggestionRepository } from "../suggestions/suggestion-server";

const dependencies = {
  access: serverAccessReader,
  verifier: clerkSessionVerifier,
  suggestions: serverSuggestionRepository,
  now: () => new Date(),
};

export const Route = createFileRoute("/api/admin/suggestions")({
  server: {
    handlers: {
      GET: ({ request }) => handleSuggestionList(dependencies, request),
      POST: ({ request }) => handleSuggestionAction(dependencies, request),
    },
  },
});
