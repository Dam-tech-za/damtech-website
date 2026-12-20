export function summarizeEnquiries(rows: readonly { status: string; xero_quote_status?: string | null; submitted_at: string | null }[]) {
  const byStatus: Record<string, number> = Object.create(null);
  const byStage: Record<string, number> = Object.create(null);
  let oldestNewSubmittedAt: string | null = null;
  for (const row of rows) {
    const stage = row.xero_quote_status === "ACCEPTED" || row.xero_quote_status === "INVOICED" ? "won" : row.status;
    byStage[stage] = (byStage[stage] ?? 0) + 1;
    byStatus[row.status] = (byStatus[row.status] ?? 0) + 1;
    if (row.status === "new" && row.submitted_at && (!oldestNewSubmittedAt ||
        Date.parse(row.submitted_at) < Date.parse(oldestNewSubmittedAt))) {
      oldestNewSubmittedAt = row.submitted_at;
    }
  }
  return {
    byStage, byStatus, all: rows.length, oldestNewSubmittedAt,
    newEnquiries: byStatus.new ?? 0,
    informationRequired: byStatus.information_required ?? 0,
    siteMeasurement: byStatus.site_measurement_required ?? 0,
    readyForQuote: byStatus.ready_for_quote ?? 0,
  };
}
