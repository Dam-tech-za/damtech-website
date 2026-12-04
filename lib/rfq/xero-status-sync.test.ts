import { test } from "node:test";
import assert from "node:assert/strict";
import { isTestContact, isTestQuoteTitle, planStatusSync, rfqNumberIn, runRfqQuoteStatusSync, type QuoteLink, type RfqLink, type StatusSyncStore } from "./xero-status-sync.ts";
import type { XeroQuoteSummary } from "../operations/xero-bridge.ts";

const quote = (over: Partial<XeroQuoteSummary>): XeroQuoteSummary =>
  ({ id: "q1", number: "QU-0001", status: "SENT", contact: "C", contact_id: "c1", date: "2026-11-20", expiry_date: null, title: null, currency: "ZAR", total: 100, ...over }) as XeroQuoteSummary;
const rfq = (over: Partial<RfqLink>): RfqLink => ({ id: "r1", status: "new", xero_quote_id: null, xero_quote_number: null, xero_quote_status: null, ...over });
const FROM = "2026-10-20";

test("a sent quote linked by number moves an open enquiry to quote_sent and links the id", () => {
  const plan = planStatusSync([quote({})], [rfq({ xero_quote_number: "qu-0001 " })], [], FROM);
  assert.equal(plan.imports.length, 0);
  assert.deepEqual(plan.updates[0].patch, { xero_quote_id: "q1", xero_quote_number: "QU-0001", xero_quote_status: "SENT", status: "quote_sent" });
  assert.equal(plan.links[0].is_primary, true);
});

test("declined main quote closes, accepted only updates the Xero status", () => {
  const linked = rfq({ xero_quote_id: "q1", xero_quote_number: "QU-0001", status: "quote_sent", xero_quote_status: "SENT" });
  const declined = planStatusSync([quote({ status: "DECLINED" })], [{ ...linked }], [], FROM);
  assert.deepEqual(declined.updates[0].patch, { xero_quote_status: "DECLINED", status: "closed" });
  const accepted = planStatusSync([quote({ status: "ACCEPTED" })], [{ ...linked }], [], FROM);
  assert.deepEqual(accepted.updates[0].patch, { xero_quote_status: "ACCEPTED" });
});

test("final statuses are never moved and unchanged rows produce no update", () => {
  const plan = planStatusSync([quote({ status: "DECLINED" })], [rfq({ xero_quote_id: "q1", xero_quote_number: "QU-0001", status: "converted", xero_quote_status: "ACCEPTED" })], [], FROM);
  assert.deepEqual(plan.updates[0].patch, { xero_quote_status: "DECLINED" });
  const links: QuoteLink[] = [{ rfq_id: "r1", xero_quote_id: "q1", quote_number: "QU-0001", status: "SENT", is_primary: true }];
  const none = planStatusSync([quote({})], [rfq({ xero_quote_id: "q1", xero_quote_number: "QU-0001", status: "quote_sent", xero_quote_status: "SENT" })], links, FROM);
  assert.equal(none.updates.length + none.links.length, 0);
});

test("unmatched quotes are imported from the cut-off date, never declined or test ones", () => {
  const plan = planStatusSync(
    [
      quote({ id: "a", number: "QU-1", contact: "Alpha Farms" }),
      quote({ id: "b", number: "QU-2", date: "2026-09-01", contact: "Beta" }),
      quote({ id: "c", number: "QU-3", status: "DECLINED", contact: "Gamma" }),
      quote({ id: "d", number: "QU-4", contact: "TEST" }),
      quote({ id: "e", number: "QU-5", contact: "Damtech Internal Test" }),
    ],
    [],
    [],
    FROM,
  );
  assert.deepEqual(plan.imports.map((q) => q.id), ["a"]);
  assert.equal(plan.skipped.length, 4);
  assert.equal(isTestContact("Testerman Boerdery"), false);
});

test("an option quote named in an enquiry's notes is attached, not imported", () => {
  const parent = rfq({ id: "p", status: "quote_sent", xero_quote_id: "main", xero_quote_number: "QU0527", internal_notes: "Also quoted QU0528 (option B) and QU0529." });
  const plan = planStatusSync([quote({ id: "q528", number: "QU0528" }), quote({ id: "q52", number: "QU052" })], [parent], [], FROM);
  assert.deepEqual(plan.links.map((l) => [l.xero_quote_id, l.rfq_id, l.is_primary, l.linked_by]), [["q528", "p", false, "number_in_notes"]]);
  assert.deepEqual(plan.imports.map((q) => q.number), ["QU052"]);
});

test("a quote for the same customer joins their open enquiry from the last 30 days", () => {
  const recent = rfq({ id: "r", status: "reviewing", company_name: "Jones Boerdery (Pty) Ltd", created_at: "2026-11-10T09:00:00Z" });
  const old = rfq({ id: "o", status: "reviewing", company_name: "Smith", created_at: "2026-09-01T09:00:00Z" });
  const plan = planStatusSync([quote({ id: "j", number: "QU9", contact: "Jones Boerdery", date: "2026-11-20" }), quote({ id: "s", number: "QU8", contact: "Smith" })], [recent, old], [], FROM);
  assert.deepEqual(plan.links.map((l) => [l.xero_quote_id, l.rfq_id, l.linked_by, l.is_primary]), [["j", "r", "same_customer", true]]);
  // No main quote yet, so this one becomes the main quote.
  assert.deepEqual(plan.updates.map((u) => [u.rfq_id, u.patch.xero_quote_number, u.patch.status]), [["r", "QU9", "quote_sent"]]);
  assert.deepEqual(plan.imports.map((q) => q.id), ["s"]);
});

test("a declined option never closes the enquiry; archived duplicates stay put", () => {
  const parent = rfq({ id: "p", status: "quote_sent", xero_quote_id: "main", xero_quote_number: "QU1", xero_quote_status: "SENT" });
  const archivedDup = rfq({ id: "dup", status: "archived", xero_quote_id: "opt", xero_quote_number: "QU2", xero_quote_status: "SENT" });
  const links: QuoteLink[] = [
    { rfq_id: "p", xero_quote_id: "main", quote_number: "QU1", status: "SENT", is_primary: true },
    { rfq_id: "p", xero_quote_id: "opt", quote_number: "QU2", status: "SENT", is_primary: false },
  ];
  const plan = planStatusSync([quote({ id: "opt", number: "QU2", status: "DECLINED" })], [parent, archivedDup], links, FROM);
  assert.equal(plan.updates.length, 0);
  assert.deepEqual(plan.links.map((l) => [l.rfq_id, l.status, l.is_primary]), [["p", "DECLINED", false]]);
  assert.equal(plan.imports.length, 0);
});

test("the run reads every status and reports updates, links and imports", async () => {
  const calls: unknown[] = [];
  const bridge = {
    call: async <T,>(tool: string, args: Record<string, unknown>) => {
      if (tool !== "get_quotes") return null as T;
      calls.push(args.status);
      return (args.status === "SENT" && args.page === 1 ? [quote({}), quote({ id: "new", number: "QU-9", contact: "Other" })] : []) as T;
    },
  };
  const imported: string[] = [];
  const upserts: string[] = [];
  const store: StatusSyncStore = {
    linkedRfqs: async () => [rfq({ xero_quote_number: "QU-0001" })],
    quoteLinks: async () => [],
    updateRfq: async () => {},
    upsertLink: async (l) => void upserts.push(l.xero_quote_id),
    importQuote: async (q) => (imported.push(q.number), "RFQ-1"),
    logEvent: async () => {},
  };
  const result = await runRfqQuoteStatusSync(bridge as never, store, { dateFrom: "2026-08-01", importFrom: FROM });
  assert.deepEqual([...new Set(calls)], ["SENT", "ACCEPTED", "DECLINED", "INVOICED"]);
  assert.equal(result.updated, 1);
  assert.equal(result.imported, 1);
  assert.deepEqual(imported, ["QU-9"]);
  assert.deepEqual(upserts, ["q1"]);
});

test("an attached option on an enquiry without a main quote is promoted once; the next one stays an option", () => {
  const r = rfq({ id: "r", status: "quote_sent" });
  const links: QuoteLink[] = [
    { rfq_id: "r", xero_quote_id: "a", quote_number: "QU1", status: "SENT", is_primary: false },
    { rfq_id: "r", xero_quote_id: "b", quote_number: "QU2", status: "SENT", is_primary: false },
  ];
  const plan = planStatusSync([quote({ id: "a", number: "QU1" }), quote({ id: "b", number: "QU2" })], [r], links, FROM);
  assert.deepEqual(plan.updates.map((u) => u.patch.xero_quote_id), ["a"]);
  assert.deepEqual(plan.links.map((l) => [l.xero_quote_id, l.is_primary]), [["a", true]]);
});

test("example, test and spam-test quotes are never imported", () => {
  const plan = planStatusSync(
    [
      quote({ id: "a", number: "QU1", contact: "Kyri", title: "Example quote: 10 kL tank" }),
      quote({ id: "b", number: "QU2", contact: "X", title: "TEST pricing" }),
      quote({ id: "c", number: "QU3", contact: "Y", title: "Reservoir (spam test 2)" }),
      quote({ id: "d", number: "QU4", contact: "Z", title: "Testing ground dam liner" }),
    ],
    [],
    [],
    FROM,
  );
  assert.deepEqual(plan.imports.map((q) => q.id), ["d"]);
  assert.equal(isTestQuoteTitle("Latest test results"), false);
});

test("a quote carrying an enquiry number joins that enquiry first", () => {
  const target = rfq({ id: "t", rfq_number: "RFQ-2026-00030", status: "reviewing" });
  const other = rfq({ id: "o", status: "reviewing", company_name: "Tribross", created_at: "2026-11-15T08:00:00Z" });
  const plan = planStatusSync([quote({ id: "q", number: "QU0255", contact: "Tribross", title: "RFQ-2026-00030 6 m reservoir" })], [target, other], [], FROM);
  assert.deepEqual(plan.links.map((l) => [l.rfq_id, l.linked_by]), [["t", "rfq_number"]]);
  assert.equal(rfqNumberIn(null, "ref rfq-2026-00044 v2"), "RFQ-2026-00044");
});

test("reference and email from Xero details place a quote before the name match", () => {
  const byRef = rfq({ id: "r", rfq_number: "RFQ-2026-00044", status: "quote_sent", xero_quote_id: "m", xero_quote_number: "QU1" });
  const byMail = rfq({ id: "e", status: "reviewing", email: "Leon@Example.co.za", created_at: "2026-10-01T08:00:00Z" });
  const byName = rfq({ id: "n", status: "reviewing", company_name: "Leon G", created_at: "2026-11-15T08:00:00Z" });
  const details = new Map([
    ["a", { reference: "RFQ-2026-00044", email: null }],
    ["b", { reference: null, email: "leon@example.co.za" }],
  ]);
  const plan = planStatusSync(
    [quote({ id: "a", number: "QU300", contact: "Leon G" }), quote({ id: "b", number: "QU301", contact: "Leon G" })],
    [byRef, byMail, byName],
    [],
    FROM,
    details,
  );
  assert.deepEqual(plan.links.map((l) => [l.xero_quote_id, l.rfq_id, l.linked_by]), [["a", "r", "rfq_number"], ["b", "e", "same_email"]]);
});

test("the run looks up Xero details only for quotes it could not place", async () => {
  const called: string[] = [];
  const bridge = {
    call: async <T,>(tool: string, args: Record<string, unknown>) => {
      called.push(tool);
      if (tool === "get_quotes") return (args.status === "SENT" && args.page === 1 ? [quote({ id: "x", number: "QU9", contact: "Nobody", contact_id: "c9" })] : []) as T;
      if (tool === "get_quote") return { reference: "RFQ-2026-00077", contact_id: "c9" } as T;
      if (tool === "get_contact") return { email: "x@y.za" } as T;
      return null as T;
    },
  };
  const upserts: string[] = [];
  const store: StatusSyncStore = {
    linkedRfqs: async () => [rfq({ id: "z", rfq_number: "RFQ-2026-00077", status: "reviewing" })],
    quoteLinks: async () => [],
    updateRfq: async () => {},
    upsertLink: async (l) => void upserts.push(`${l.rfq_id}:${l.linked_by}`),
    importQuote: async () => "RFQ-NEW",
    logEvent: async () => {},
  };
  const result = await runRfqQuoteStatusSync(bridge as never, store, { dateFrom: "2026-08-01", importFrom: FROM });
  assert.equal(called.filter((t) => t === "get_quote").length, 1);
  assert.equal(result.imported, 0);
  assert.deepEqual(upserts, ["z:rfq_number"]);
});
