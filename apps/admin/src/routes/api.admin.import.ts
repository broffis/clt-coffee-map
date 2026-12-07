import { createFileRoute } from "@tanstack/react-router";
import { clerkSessionVerifier } from "../authentication/clerk-server";
import { readImportGeography } from "../imports/import-geography";
import { handleReviewedImport } from "../imports/reviewed-import-handler";
import { commitServerImport } from "../imports/reviewed-import-server";
import { serverAccessReader } from "../persistence/access-server";

export const Route = createFileRoute("/api/admin/import")({
  server: {
    handlers: {
      POST: ({ request }) =>
        handleReviewedImport(
          {
            access: serverAccessReader,
            verifier: clerkSessionVerifier,
            get geography() {
              return readImportGeography(process.env);
            },
            newId: () => crypto.randomUUID(),
            commit: commitServerImport,
          },
          request,
        ),
    },
  },
});
