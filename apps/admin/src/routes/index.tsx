import { Show, SignInButton, UserButton } from "@clerk/tanstack-react-start";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { ClassificationReview } from "../classification/ClassificationReview";
import {
  confirmClassification,
  loadClassificationReview,
  requestClassificationCutover,
  retryClassificationRegeneration,
} from "../classification/classification-client";
import { requestBulkPublication } from "../editor/bulk-publication-client";
import {
  loadCandidateRequest,
  reviewCandidateRequest,
} from "../editor/candidate-client";
import { EditorWorkspace } from "../editor/EditorWorkspace";
import { loadEditorRecordsRequest } from "../editor/editor-records-client";
import { saveLocationDraftRequest } from "../editor/location-draft-client";
import { uploadPhotoRequest } from "../editor/photo-upload-client";
import { updateLocationPublication } from "../editor/publication-client";
import { saveShopDraftRequest } from "../editor/shop-draft-client";
import {
  loadVerificationHistory,
  sendVerification,
} from "../editor/verification-client";
import { ReviewedImport } from "../imports/ReviewedImport";
import { uploadReviewedImport } from "../imports/reviewed-import-client";
import { SuggestionInbox } from "../suggestions/SuggestionInbox";
import {
  loadSuggestionsRequest,
  suggestionActionRequest,
} from "../suggestions/suggestion-client";

export const Route = createFileRoute("/")({
  component: Home,
});

export function Home() {
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [importVersion, setImportVersion] = useState(0);

  async function checkAccess() {
    setChecking(true);
    setMessage(null);
    try {
      const response = await fetch("/api/admin/access", {
        cache: "no-store",
        credentials: "same-origin",
      });
      switch (response.status) {
        case 200:
          setMessage("Admin access is approved.");
          break;
        case 401:
          setMessage(
            "Your session could not be verified. Please sign in again.",
          );
          break;
        case 403:
          setMessage("This account is not approved for private admin access.");
          break;
        case 503:
          setMessage("Permissions could not be verified. Try again later.");
          break;
        default:
          setMessage("Access check failed. Please try again.");
      }
    } catch {
      setMessage("Access check failed. Please try again.");
    } finally {
      setChecking(false);
    }
  }

  return (
    <main>
      <h1>Coffee Map administration</h1>
      <p>
        Signing in does not grant private admin access. Approval is separate.
      </p>
      <Show when="signed-out">
        <SignInButton mode="modal" forceRedirectUrl="/">
          <button type="button">Sign in</button>
        </SignInButton>
      </Show>
      <Show when="signed-in">
        <UserButton />
        <button type="button" onClick={checkAccess} disabled={checking}>
          {checking ? "Checking access..." : "Check admin access"}
        </button>
        {message !== null && (
          <p role="status" aria-label="Access check">
            {message}
          </p>
        )}
        <SuggestionInbox
          load={loadSuggestionsRequest}
          action={suggestionActionRequest}
        />
        <ClassificationReview
          load={loadClassificationReview}
          confirm={confirmClassification}
          cutover={requestClassificationCutover}
          regenerate={retryClassificationRegeneration}
        />
        <h2>Shops and locations</h2>
        <p>Saving creates or updates unpublished drafts only.</p>
        <ReviewedImport
          upload={uploadReviewedImport}
          onImported={() => setImportVersion((version) => version + 1)}
        />
        <EditorWorkspace
          key={importVersion}
          load={loadEditorRecordsRequest}
          saveShop={saveShopDraftRequest}
          uploadPhoto={uploadPhotoRequest}
          saveLocation={saveLocationDraftRequest}
          updatePublication={updateLocationPublication}
          loadCandidates={loadCandidateRequest}
          reviewCandidate={reviewCandidateRequest}
          verify={sendVerification}
          loadHistory={loadVerificationHistory}
          bulkPublication={requestBulkPublication}
        />
      </Show>
    </main>
  );
}
