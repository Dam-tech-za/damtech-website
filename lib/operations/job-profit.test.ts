import { test } from "node:test";
import assert from "node:assert/strict";
import { buildJobProfit, bookingDates, exVatCents, formatRandCents, groupByCustomer, toCents, type JobProject } from "./job-profit.ts";

const RATES = { labourPerCrewDayCents: 100_000, overheadPerSiteDayCents: 200_000 }; // made-up test rates

const project = (over: Partial<JobProject> = {}): JobProject => ({ id: "p1", title: "Job", customer_name: "Client", xero_quote_numbers: ["QU0001"], stage: "scheduled", completed_at: null, ...over });

test("money helpers work in cents without drift", () => {
  assert.equal(toCents("12345.67"), 1_234_567);
  assert.equal(toCents(0.1 + 0.2), 30);
  assert.equal(toCents("4321"), 432_100);
  assert.equal(exVatCents(toCents("1000.01")), 86_957); // 869.574 -> R869.57
  assert.equal(exVatCents(toCents("23000.00")), 2_000_000);
  assert.equal(formatRandCents(1_234_567), "R12,345.67");
  assert.equal(formatRandCents(-150), "−R1.50");
});

test("GP and surplus for a project with 2 orders and 1 invoice, to the cent", () => {
  const rows = buildJobProfit(
    [project()],
    [
      { project_id: "p1", cost_excl_vat: "1000.10", status: "paid" },
      { project_id: "p1", cost_excl_vat: "2500.25", status: "ordered" },
    ],
    [{ project_id: "p1", total_incl_vat: "11500.00", xero_status: "PAID", kind: "unclassified" }],
    [{ project_id: "p1", kind: "project", status: "confirmed", start_at: "2026-11-30T22:00:00Z", end_at: "2026-12-02T22:00:00Z" }],
    RATES,
  );
  const r = rows[0];
  assert.equal(r.invoicedExVatCents, 1_000_000); // R10,000.00
  assert.equal(r.costCents, 350_035); // R3,500.35
  assert.equal(r.gpCents, 649_965); // R6,499.65
  assert.equal(r.gpPct, 65);
  assert.equal(r.crewDays, 2); // 1 and 2 Dec SAST
  assert.equal(r.labourCents, 2 * 100_000);
  assert.equal(r.overheadCents, 2 * 200_000);
  assert.equal(r.surplusCents, 649_965 - 200_000 - 400_000); // R499.65
  assert.equal(r.surplusPerSiteDayCents, Math.round(49_965 / 2));
  assert.equal(r.provisional, true);
});

test("a cancelled order and voided invoices are left out", () => {
  const [r] = buildJobProfit(
    [project()],
    [
      { project_id: "p1", cost_excl_vat: "100.00", status: "paid" },
      { project_id: "p1", cost_excl_vat: "9999.99", status: "cancelled" },
    ],
    [
      { project_id: "p1", total_incl_vat: "1150.00", xero_status: "AUTHORISED", kind: "unclassified" },
      { project_id: "p1", total_incl_vat: "5000.00", xero_status: "VOIDED", kind: "unclassified" },
    ],
    [],
    RATES,
  );
  assert.equal(r.costCents, 10_000);
  assert.equal(r.orderCount, 1);
  assert.equal(r.invoicedExVatCents, 100_000);
});

test("a completed project with no costs shows costs missing; open projects without costs are not listed", () => {
  const rows = buildJobProfit([project({ id: "done", stage: "completed", completed_at: "2026-12-01T10:00:00Z" }), project({ id: "open" }), project({ id: "draftonly" })], [], [{ project_id: "draftonly", total_incl_vat: "100", xero_status: "DRAFT", kind: null }], [], RATES);
  assert.deepEqual(rows.map((r) => [r.projectId, r.costsMissing, r.provisional]), [["done", true, true]]);
});

test("GP bands, large-job site-day check and provisional flag", () => {
  const [r] = buildJobProfit(
    [project({ stage: "completed", completed_at: "2026-12-01T10:00:00Z" })],
    [{ project_id: "p1", cost_excl_vat: "140000.00", status: "paid" }],
    [{ project_id: "p1", total_incl_vat: "230000.00", xero_status: "PAID", kind: "unclassified" }],
    [{ project_id: "p1", kind: "project", status: "completed", start_at: "2026-11-01T22:00:00Z", end_at: "2026-11-06T22:00:00Z" }],
    RATES,
  );
  assert.equal(r.invoicedExVatCents, 20_000_000);
  assert.equal(r.gpPct, 30);
  assert.equal(r.gpBand, "amber");
  assert.equal(r.largeJob, true);
  assert.equal(r.crewDays, 5);
  assert.equal(r.belowSiteDayMinimum, true); // (60,000 − 5×3,000) / 5 = 9,000 < 10,000
  assert.equal(r.provisional, false); // completed and every cost paid
});

test("customer subtotal across two quotes for one site", () => {
  const rows = buildJobProfit(
    [
      project({ id: "a", title: "QT0001", customer_name: "Example Farm", xero_quote_numbers: ["QU0001"] }),
      project({ id: "b", title: "QT0002", customer_name: "Example Farm", xero_quote_numbers: ["QU0002"] }),
    ],
    [{ project_id: "b", cost_excl_vat: "21111.11", status: "paid" }], // "a" is invoiced but has no costs yet
    [
      { project_id: "a", total_incl_vat: "23000.00", xero_status: "PAID", kind: "unclassified" },
      { project_id: "b", total_incl_vat: "34500.00", xero_status: "PAID", kind: "unclassified" },
    ],
    [],
    null,
  );
  const [group] = groupByCustomer(rows);
  assert.equal(group.total?.invoicedExVatCents, 5_000_000);
  assert.equal(group.total?.costCents, 2_111_111);
  assert.equal(group.total?.gpCents, 2_888_889);
  assert.equal(group.total?.gpPct, 57.8);
  assert.equal(group.rows.length, 2);
  assert.equal(rows[0].surplusCents, null); // no rates set: no surplus
});

test("booking days are South African dates", () => {
  assert.deepEqual(bookingDates("2026-11-30T22:00:00Z", "2026-12-01T22:00:00Z"), ["2026-12-01"]);
  assert.deepEqual(bookingDates("2026-12-01T06:00:00Z", "2026-12-01T14:00:00Z"), ["2026-12-01"]);
});
