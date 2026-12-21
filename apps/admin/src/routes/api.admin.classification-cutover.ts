import { createFileRoute } from "@tanstack/react-router";
import { clerkSessionVerifier } from "../authentication/clerk-server";
import { handleClassificationCutover } from "../classification/cutover-handler";
import { serverClassificationCutoverStore } from "../classification/cutover-server";
import { serverAccessReader } from "../persistence/access-server";
import { createPublicRegenerationTrigger } from "../publication/public-regeneration";

// Temporary one-time migration endpoint. Remove after cutover.
export const Route = createFileRoute("/api/admin/classification-cutover")({
  server: {
    handlers: {
      POST: ({ request }) =>
        handleClassificationCutover(
          {
            access: serverAccessReader,
            verifier: clerkSessionVerifier,
            store: serverClassificationCutoverStore,
            regeneration: createPublicRegenerationTrigger(process.env),
          },
          request,
        ),
    },
  },
});
