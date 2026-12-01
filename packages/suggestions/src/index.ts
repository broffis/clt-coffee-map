export interface SuggestionInput {
  readonly name: string;
  readonly details: string;
  readonly email: string;
  readonly address: string | null;
  readonly link: string | null;
}

export interface SuggestionDocument extends SuggestionInput {
  readonly _id: string;
  readonly createdAt: Date;
  readonly reviewedAt: Date | null;
  readonly reviewedBy: string | null;
  readonly retained: boolean;
  readonly expiresAt?: Date;
}

export interface SuggestionRecord extends SuggestionInput {
  readonly id: string;
  readonly createdAt: string;
  readonly reviewedAt: string | null;
  readonly reviewedBy: string | null;
  readonly retained: boolean;
}

export const SUGGESTION_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

export class SuggestionConfigurationError extends Error {
  constructor() {
    super("Suggestion database configuration is invalid.");
    this.name = "SuggestionConfigurationError";
  }
}

export function readSuggestionDatabaseConfig(
  env: Readonly<Record<string, string | undefined>>,
): { readonly uri: string; readonly databaseName: string } {
  const uri = env.SUGGESTIONS_MONGODB_URI?.trim() ?? "";
  const databaseName = env.SUGGESTIONS_MONGODB_DB_NAME?.trim() ?? "";
  if (!/^mongodb(\+srv)?:\/\//.test(uri) || databaseName === "") {
    throw new SuggestionConfigurationError();
  }
  return { uri, databaseName };
}

export type SuggestionErrors = Partial<
  Record<"form" | "name" | "details" | "email" | "address" | "link", string>
>;

export type SuggestionValidation =
  | { readonly ok: true; readonly value: SuggestionInput }
  | { readonly ok: false; readonly errors: SuggestionErrors };

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function validateSuggestion(input: unknown): SuggestionValidation {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return { ok: false, errors: { form: "Enter a suggestion." } };
  }
  const fields = input as Record<string, unknown>;
  const name = text(fields.name);
  const details = text(fields.details);
  const email = text(fields.email);
  const address = text(fields.address);
  const link = text(fields.link);
  const errors: SuggestionErrors = {};

  if (name.length === 0 || name.length > 120) {
    errors.name = "Enter a shop name of at most 120 characters.";
  }
  if (details.length === 0 || details.length > 3000) {
    errors.details = "Enter details of at most 3000 characters.";
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = "Enter a valid email address.";
  }
  if (
    (fields.address != null && typeof fields.address !== "string") ||
    address.length > 300
  ) {
    errors.address = "Enter an address of at most 300 characters.";
  }
  if (fields.link != null && typeof fields.link !== "string") {
    errors.link = "Enter a valid HTTPS link.";
  } else if (link !== "") {
    if (link.length > 2048 || !URL.canParse(link)) {
      errors.link = "Enter a valid HTTPS link.";
    } else {
      const url = new URL(link);
      if (
        url.protocol !== "https:" ||
        url.username !== "" ||
        url.password !== ""
      ) {
        errors.link = "Enter a valid HTTPS link.";
      }
    }
  }
  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    value: {
      name,
      details,
      email,
      address: address || null,
      link: link || null,
    },
  };
}
