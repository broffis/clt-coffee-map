import { createFileRoute } from "@tanstack/react-router";
import { clerkSessionVerifier } from "../authentication/clerk-server";
import {
  handleVerification,
  handleVerificationHistory,
} from "../editor/verification-handler";
import { serverAccessReader } from "../persistence/access-server";
import {
  listRecentVerifications,
  serverVerificationRepository,
} from "../persistence/editor-server";

export const Route = createFileRoute("/api/admin/verification")({
  server: {
    handlers: {
      GET: ({ request }) =>
        handleVerificationHistory(
          {
            access: serverAccessReader,
            verifier: clerkSessionVerifier,
            list: listRecentVerifications,
          },
          request,
        ),
      POST: ({ request }) =>
        handleVerification(
          {
            access: serverAccessReader,
            verifier: clerkSessionVerifier,
            repository: serverVerificationRepository,
            now: () => new Date(),
          },
          request,
        ),
    },
  },
});
