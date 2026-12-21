import assert from "node:assert/strict";
import { test } from "node:test";
import { summarizeEnquiries } from "./enquiry-summary.ts";

test("only open enquiry states contribute and oldest uses absolute time", () => {
  const rows = ["new", "information_required", "site_measurement_required", "ready_for_quote", "closed"]
    .map(status => ({ status, submitted_at: null }));
  const { byStage, byStatus, all, ...summary } = summarizeEnquiries([
    ...rows,
    { status: "new", submitted_at: "2026-11-01T07:00:00Z" },
    { status: "new", submitted_at: "2026-11-01T08:00:00+02:00" },
  ]);
  assert.equal(byStage.new, 3);
  assert.equal(byStatus.closed, 1);
  assert.equal(all, 7);
  assert.deepEqual(summary, {
    newEnquiries: 3, informationRequired: 1, siteMeasurement: 1, readyForQuote: 1,
    oldestNewSubmittedAt: "2026-11-01T08:00:00+02:00",
  });
});

test("wins come from the Xero status and never overlap open stages or legacy drafts", () => {
  const { byStage } = summarizeEnquiries([
    { status: "converted", submitted_at: null, xero_quote_status: "DRAFT" },
    { status: "quote_sent", submitted_at: null, xero_quote_status: "ACCEPTED" },
    { status: "new", submitted_at: null, xero_quote_status: "INVOICED" },
    { status: "quote_sent", submitted_at: null, xero_quote_status: "SENT" },
  ]);
  assert.deepEqual({ ...byStage }, { converted: 1, won: 2, quote_sent: 1 });
});
