import { createFileRoute } from "@tanstack/react-router";
import { clerkSessionVerifier } from "../authentication/clerk-server";
import { serverAccessReader } from "../persistence/access-server";
import { serverPhotoDelivery } from "../photos/delivery-server";
import { handleBulkPublication } from "../publication/bulk-publication";
import { serverBulkPublicationStore } from "../publication/bulk-publication-server";
import { createPublicRegenerationTrigger } from "../publication/public-regeneration";

export const Route = createFileRoute("/api/admin/bulk-publication")({
  server: {
    handlers: {
      POST: ({ request }) =>
        handleBulkPublication(
          {
            access: serverAccessReader,
            verifier: clerkSessionVerifier,
            store: serverBulkPublicationStore,
            photoDelivery: serverPhotoDelivery,
            regeneration: createPublicRegenerationTrigger(process.env),
          },
          request,
        ),
    },
  },
});
