export const REVIEW_REQUIRED = "Confirm the customer, service, site and scope in the project details before scheduling.";

/** Planning can continue during review. Staff must explicitly clear review before committing work. */
export function reviewBlocksStage(needsReview: boolean, stage: string): boolean {
  return needsReview && stage !== "awaiting_deposit" && stage !== "planning";
}

/** Pre-sale site visits are independent of installation approval. Keep cancellation available. */
export function requiresBookingReview(booking: { project_id: string | null; status: string; kind: string }): boolean {
  return Boolean(booking.project_id) && booking.status !== "cancelled" && booking.kind !== "site_inspection";
}
