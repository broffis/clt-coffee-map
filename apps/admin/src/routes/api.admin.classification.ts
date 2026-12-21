import { createFileRoute } from "@tanstack/react-router";
import { clerkSessionVerifier } from "../authentication/clerk-server";
import { handleClassificationRequest } from "../classification/handler";
import { serverClassificationReviewStore } from "../classification/mongo-server";
import { serverAccessReader } from "../persistence/access-server";

const dependencies = {
  access: serverAccessReader,
  verifier: clerkSessionVerifier,
  store: serverClassificationReviewStore,
};

// Temporary one-time migration endpoint. Remove after cutover.
export const Route = createFileRoute("/api/admin/classification")({
  server: {
    handlers: {
      GET: ({ request }) => handleClassificationRequest(dependencies, request),
      POST: ({ request }) => handleClassificationRequest(dependencies, request),
    },
  },
});
