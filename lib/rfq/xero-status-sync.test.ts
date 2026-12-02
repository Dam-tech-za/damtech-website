import { test } from "node:test";
import assert from "node:assert/strict";
import { planStatusSync, runRfqQuoteStatusSync, type RfqLink, type StatusSyncStore } from "./xero-status-sync.ts";
import type { XeroQuoteSummary } from "../operations/xero-bridge.ts";

const quote = (over: Partial<XeroQuoteSummary>): XeroQuoteSummary =>
  ({ id: "q1", number: "QU-0001", status: "SENT", contact: "C", contact_id: "c1", date: "2026-11-20", expiry_date: null, title: null, currency: "ZAR", total: 100, ...over }) as XeroQuoteSummary;
const rfq = (over: Partial<RfqLink>): RfqLink => ({ id: "r1", status: "new", xero_quote_id: null, xero_quote_number: null, xero_quote_status: null, ...over });

test("a sent quote linked by number moves an open enquiry to quote_sent and links the id", () => {
  const plan = planStatusSync([quote({})], [rfq({ xero_quote_number: "qu-0001 " })], "2026-10-20");
  assert.equal(plan.imports.length, 0);
  assert.deepEqual(plan.updates[0].patch, { xero_quote_id: "q1", xero_quote_number: "QU-0001", xero_quote_status: "SENT", status: "quote_sent" });
});

test("declined closes, accepted only updates the Xero status", () => {
  const declined = planStatusSync([quote({ status: "DECLINED" })], [rfq({ xero_quote_id: "q1", xero_quote_number: "QU-0001", status: "quote_sent", xero_quote_status: "SENT" })], "2026-10-20");
  assert.deepEqual(declined.updates[0].patch, { xero_quote_status: "DECLINED", status: "closed" });
  const accepted = planStatusSync([quote({ status: "ACCEPTED" })], [rfq({ xero_quote_id: "q1", xero_quote_number: "QU-0001", status: "quote_sent", xero_quote_status: "SENT" })], "2026-10-20");
  assert.deepEqual(accepted.updates[0].patch, { xero_quote_status: "ACCEPTED" });
});

test("final statuses are never moved and unchanged rows produce no update", () => {
  const plan = planStatusSync([quote({ status: "DECLINED" })], [rfq({ xero_quote_id: "q1", xero_quote_number: "QU-0001", status: "converted", xero_quote_status: "ACCEPTED" })], "2026-10-20");
  assert.deepEqual(plan.updates[0].patch, { xero_quote_status: "DECLINED" });
  const none = planStatusSync([quote({})], [rfq({ xero_quote_id: "q1", xero_quote_number: "QU-0001", status: "quote_sent", xero_quote_status: "SENT" })], "2026-10-20");
  assert.equal(none.updates.length, 0);
});

test("unmatched quotes are imported from the cut-off date, never declined ones", () => {
  const plan = planStatusSync(
    [quote({ id: "a", number: "QU-1" }), quote({ id: "b", number: "QU-2", date: "2026-09-01" }), quote({ id: "c", number: "QU-3", status: "DECLINED" })],
    [],
    "2026-10-20",
  );
  assert.deepEqual(plan.imports.map((q) => q.id), ["a"]);
});

test("the run reads every status and reports updates and imports", async () => {
  const calls: unknown[] = [];
  const bridge = {
    call: async <T,>(_tool: string, args: Record<string, unknown>) => {
      calls.push(args.status);
      return (args.status === "SENT" && args.page === 1 ? [quote({}), quote({ id: "new", number: "QU-9" })] : []) as T;
    },
  };
  const imported: string[] = [];
  const store: StatusSyncStore = {
    linkedRfqs: async () => [rfq({ xero_quote_number: "QU-0001" })],
    updateRfq: async () => {},
    importQuote: async (q) => (imported.push(q.number), "RFQ-1"),
    logEvent: async () => {},
  };
  const result = await runRfqQuoteStatusSync(bridge as never, store, { dateFrom: "2026-08-01", importFrom: "2026-10-20" });
  assert.deepEqual([...new Set(calls)], ["SENT", "ACCEPTED", "DECLINED", "INVOICED"]);
  assert.equal(result.updated, 1);
  assert.equal(result.imported, 1);
  assert.deepEqual(imported, ["QU-9"]);
});
