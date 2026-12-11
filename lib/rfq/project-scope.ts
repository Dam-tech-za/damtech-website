/**
 * "Supply only / Supply and install / Not sure" on the public quote form.
 * Stored in rfqs.simple_service_fields.projectScope (existing JSONB column,
 * shown on the admin RFQ page) — no schema change.
 */
export const PROJECT_SCOPE_OPTIONS = [
  "Supply only",
  "Supply and install",
  "Not sure",
] as const;

export type ProjectScope = (typeof PROJECT_SCOPE_OPTIONS)[number];

export const PROJECT_SCOPE_REQUIRED_MESSAGE =
  "Please choose supply only, supply and install, or not sure.";

/** Returns the matching option, or "" for anything else (blank, tampered). */
export function normaliseProjectScope(value: unknown): ProjectScope | "" {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  return (PROJECT_SCOPE_OPTIONS as readonly string[]).includes(trimmed)
    ? (trimmed as ProjectScope)
    : "";
}

/**
 * Scope is required on the /quote/ form, except for fixed-price catalogue kit
 * invoice requests (those are supply-only by definition).
 */
export function checkProjectScope(input: {
  projectScope: string;
  isCatalogueRequest: boolean;
}): string | null {
  if (input.isCatalogueRequest) return null;
  return normaliseProjectScope(input.projectScope) ? null : PROJECT_SCOPE_REQUIRED_MESSAGE;
}
