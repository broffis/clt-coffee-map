import { createFileRoute } from "@tanstack/react-router";
import { clerkSessionVerifier } from "../authentication/clerk-server";
import { handleEditorRecords } from "../editor/editor-records";
import { handleShopDraftSave } from "../editor/shop-draft-handler";
import { readImportGeography } from "../imports/import-geography";
import { serverAccessReader } from "../persistence/access-server";
import { serverEditorRepositories } from "../persistence/editor-server";
import { serverPhotoStorage } from "../photos/storage-server";

const dependencies = {
  access: serverAccessReader,
  repositories: serverEditorRepositories,
  verifier: clerkSessionVerifier,
};

export const Route = createFileRoute("/api/admin/shops")({
  server: {
    handlers: {
      GET: ({ request }) =>
        handleEditorRecords(
          {
            ...dependencies,
            get geography() {
              return readImportGeography(process.env);
            },
          },
          request,
        ),
      POST: ({ request }) =>
        handleShopDraftSave(
          {
            ...dependencies,
            storage: serverPhotoStorage,
            newId: () => crypto.randomUUID(),
          },
          request,
        ),
    },
  },
});
