import {
  type SuggestionErrors,
  type SuggestionInput,
  validateSuggestion,
} from "@clt-coffee/suggestions";
import { Button } from "@clt-coffee/ui";
import { type FormEvent, useEffect, useRef, useState } from "react";

export type SuggestionSubmission = SuggestionInput & {
  readonly company: string;
};

export type SubmissionOutcome =
  | { readonly ok: true }
  | { readonly ok: false; readonly message: string };

export function SuggestionForm({
  submit,
}: {
  readonly submit: (input: SuggestionSubmission) => Promise<SubmissionOutcome>;
}) {
  const [errors, setErrors] = useState<SuggestionErrors>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (Object.keys(errors).length > 0) {
      formRef.current
        ?.querySelector<HTMLElement>('[aria-invalid="true"]')
        ?.focus();
    }
  }, [errors]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const validation = validateSuggestion(Object.fromEntries(fields));
    setMessage("");
    if (!validation.ok) {
      setErrors(validation.errors);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const result = await submit({
        ...validation.value,
        company: String(fields.get("company") ?? ""),
      });
      if (result.ok) {
        form.reset();
        setMessage("Your suggestion was saved for review. Thank you!");
      } else {
        setMessage(result.message);
      }
    } catch {
      setMessage("Your suggestion could not be sent. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="suggestion-heading">
      <h2 id="suggestion-heading">Suggest a shop or correction</h2>
      <p>
        Suggestions are private and reviewed by an administrator. They are not
        published automatically. Your email may be used to follow up.
      </p>
      <p>
        Suggestions, including unread ones, become eligible for deletion 30 days
        after submission unless retained. Administrators may delete them sooner;
        retained suggestions and backup copies may be kept longer. Deletion can
        be delayed. To limit abuse, a keyed representation of your network
        address is temporarily stored; infrastructure providers may keep logs.
      </p>
      <noscript>JavaScript is required to send a suggestion.</noscript>
      <form
        ref={formRef}
        aria-label="Suggestion"
        className="suggestion-form"
        method="post"
        action="/api/suggestions"
        noValidate
        onSubmit={handleSubmit}
      >
        <fieldset disabled={busy}>
          <label htmlFor="suggestion-name">Shop name (required)</label>
          <input
            id="suggestion-name"
            name="name"
            required
            maxLength={120}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? "suggestion-name-error" : undefined}
          />
          {errors.name && <p id="suggestion-name-error">{errors.name}</p>}

          <label htmlFor="suggestion-details">Details (required)</label>
          <textarea
            id="suggestion-details"
            name="details"
            required
            maxLength={3000}
            aria-invalid={Boolean(errors.details)}
            aria-describedby={
              errors.details ? "suggestion-details-error" : undefined
            }
          />
          {errors.details && (
            <p id="suggestion-details-error">{errors.details}</p>
          )}

          <label htmlFor="suggestion-email">Follow-up email (required)</label>
          <input
            id="suggestion-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={254}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={
              errors.email ? "suggestion-email-error" : undefined
            }
          />
          {errors.email && <p id="suggestion-email-error">{errors.email}</p>}

          <label htmlFor="suggestion-address">Address (optional)</label>
          <input
            id="suggestion-address"
            name="address"
            maxLength={300}
            aria-invalid={Boolean(errors.address)}
            aria-describedby={
              errors.address ? "suggestion-address-error" : undefined
            }
          />
          {errors.address && (
            <p id="suggestion-address-error">{errors.address}</p>
          )}
          <label htmlFor="suggestion-link">HTTPS link (optional)</label>
          <input
            id="suggestion-link"
            name="link"
            type="url"
            maxLength={2048}
            aria-invalid={Boolean(errors.link)}
            aria-describedby={errors.link ? "suggestion-link-error" : undefined}
          />
          {errors.link && <p id="suggestion-link-error">{errors.link}</p>}
          <div className="suggestion-honeypot" aria-hidden="true">
            <label htmlFor="suggestion-company">Company</label>
            <input
              id="suggestion-company"
              name="company"
              tabIndex={-1}
              autoComplete="off"
            />
          </div>
          <Button type="submit">
            {busy ? "Sending..." : "Send suggestion"}
          </Button>
        </fieldset>
      </form>
      <p role="status">{message}</p>
    </section>
  );
}
