import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { classifyInvoices, projectMoney, type MoneyInvoice } from "./project-money.ts";
import { refreshProjectXeroCache } from "./xero-money-refresh.ts";

const TODAY = "2026-11-01";
const inv = (p: Partial<MoneyInvoice>): MoneyInvoice => ({
  invoice_number: "INV1",
  reference: null,
  kind: "unclassified",
  xero_status: "AUTHORISED",
  total_incl_vat: 0,
  amount_paid: 0,
  amount_due: 0,
  invoice_date: "2026-10-21",
  due_date: "2026-10-28",
  ...p,
});

const HIRE_Q = 71311.73;
const hireDeposit = inv({
  invoice_number: "INV0144",
  reference: "Hire Engineering - 69 kL reservoir with roof, Modimolle (Nylstroom) farm - DEPOSIT INVOICE",
  xero_status: "PAID",
  total_incl_vat: 55000,
  amount_paid: 55000,
  amount_due: 0,
});

describe("Hire Engineering (quote QU0321, deposit INV0144)", () => {
  it("shows the deposit as a deposit, not as full payment", () => {
    const m = projectMoney([hireDeposit], HIRE_Q, TODAY);
    assert.equal(m.invoiced, 55000);
    assert.equal(m.paid, 55000);
    assert.equal(m.due, 0);
    assert.equal(m.notYetInvoiced, 16311.73);
    assert.equal(m.remainingOnQuote, 16311.73);
    assert.equal(m.pctPaid, 77);
    assert.equal(m.overdue, false);
    assert.equal(m.label, "deposit_paid");
    assert.equal(m.kinds[0].kind, "deposit");
  });
  it("balance raised and overdue → balance due; paid → paid in full", () => {
    const balance = inv({ invoice_number: "INV0200", reference: "QU0321 - BALANCE INVOICE", invoice_date: "2026-11-10", due_date: "2026-10-31", total_incl_vat: 16311.73, amount_due: 16311.73 });
    const m = projectMoney([hireDeposit, balance], HIRE_Q, TODAY);
    assert.equal(m.invoiced, HIRE_Q);
    assert.equal(m.notYetInvoiced, 0);
    assert.equal(m.due, 16311.73);
    assert.equal(m.overdue, true);
    assert.equal(m.label, "balance_due");
    const paid = projectMoney([hireDeposit, { ...balance, xero_status: "PAID", amount_paid: 16311.73, amount_due: 0 }], HIRE_Q, TODAY);
    assert.equal(paid.label, "paid_in_full");
    assert.equal(paid.pctPaid, 100);
  });
});

describe("rules", () => {
  it("never treats the un-invoiced balance as owed", () => {
    const m = projectMoney([hireDeposit], HIRE_Q, TODAY);
    assert.equal(m.due, 0);
    assert.ok(m.notYetInvoiced! > 0);
  });
  it("ignores draft and voided invoices", () => {
    const m = projectMoney([inv({ xero_status: "VOIDED", total_incl_vat: 100 }), inv({ xero_status: "DRAFT", total_incl_vat: 50 })], 100, TODAY);
    assert.equal(m.invoiced, 0);
    assert.equal(m.label, null);
  });
  it("a deposit alone is never paid in full, even without a quote", () => {
    const m = projectMoney([hireDeposit], null, TODAY);
    assert.notEqual(m.label, "paid_in_full");
  });
  it("a single full invoice paid → paid in full", () => {
    const m = projectMoney([inv({ total_incl_vat: 56606.8, amount_paid: 56606.8, xero_status: "PAID", reference: "RFQ-2026-00065" })], 56606.8, TODAY);
    assert.equal(m.kinds[0].kind, "full");
    assert.equal(m.label, "paid_in_full");
  });
  it("issued but unpaid deposit → deposit invoiced; part paid → portion of deposit", () => {
    const d = inv({ reference: "X - DEPOSIT INVOICE", total_incl_vat: 80, amount_due: 80 });
    assert.equal(projectMoney([d], 100, TODAY).label, "deposit_invoiced");
    assert.equal(projectMoney([{ ...d, amount_paid: 30, amount_due: 50 }], 100, TODAY).label, "portion_of_deposit_paid");
  });
  it("overdue only when something is due and the date has passed", () => {
    assert.equal(projectMoney([inv({ total_incl_vat: 80, amount_due: 80, due_date: "2026-11-05" })], 100, TODAY).overdue, false);
    assert.equal(projectMoney([inv({ total_incl_vat: 80, amount_due: 80, due_date: "2026-10-05" })], 100, TODAY).overdue, true);
  });
  it("a kind chosen by a person wins over the guess", () => {
    const k = classifyInvoices([inv({ kind: "progress", reference: "DEPOSIT", total_incl_vat: 10 })], 100);
    assert.deepEqual(k[0], { kind: "progress", chosen: true });
  });
});


describe("manual Xero payment refresh", () => {
  const invoice = {
    id: "invoice", type: "ACCREC", status: "PAID", total: 5000, amount_paid: 5000, amount_due: 0, due_date: null,
  };

  async function run(failure = "") {
    const invoices = failure === "quote-only" ? [] : [{ id: "i", xero_invoice_id: "invoice", kind: "deposit" }];
    const quotes = [{ id: "q", xero_quote_id: "quote" }];
    const project = { id: "p", updated_at: "initial", quoted_total_incl_vat: 10000, payment_label_override: "manual" };
    const changes: Record<string, unknown>[] = [];
    let reads = 0;
    const db = {
      from(table: string) {
        let patch: Record<string, unknown> | null = null;
        const rows = table === "ops_projects" ? [project] : table === "ops_xero_invoice_links" ? invoices : quotes;
        const query = {
          select: () => query,
          eq: () => query,
          update(values: Record<string, unknown>) { patch = values; return query; },
          single() {
            if (failure === table || (failure === "project-read" && !patch)) return { data: null, error: {} };
            if (patch) {
              if (table === "ops_projects") changes.push(patch);
              Object.assign(rows[0], patch);
            }
            return { data: rows[0], error: null };
          },
          then(resolve: (result: object) => void) {
            if (table === "ops_xero_invoice_links") {
              reads++;
              if (failure === "final-read" && reads === 2) return resolve({ data: null, error: {} });
              if (failure === "truncated") return resolve({ data: [], count: 1, error: null });
            }
            resolve({ data: rows, count: rows.length, error: null });
          },
        };
        return query;
      },
    };
    const bridge = {
      async call(tool: string) {
        if (failure === "quote-timeout" && tool === "get_quote") throw new Error("timeout");
        if (tool === "get_quote") return { id: "quote", total: 10000, status: "ACCEPTED" };
        if (failure === "invalid") return { ...invoice, amount_due: null };
        if (failure === "wrong-id") return { ...invoice, id: "other" };
        if (failure === "overdue") return { ...invoice, status: "AUTHORISED", amount_paid: 0, amount_due: 5000, due_date: "2026-10-10" };
        return invoice;
      },
    };
    const result = await refreshProjectXeroCache(db as never, bridge as never, "p", TODAY);
    return { result, changes, invoices };
  }

  it("uses the scheduled summary and keeps staff classifications and labels", async () => {
    const { result, changes, invoices } = await run();
    assert.deepEqual(result, { ok: true, invoices: 1, quotes: 1 });
    assert.equal(changes.length, 1);
    assert.deepEqual(changes[0], {
      payment_status: "paid_up_to_date", amount_invoiced: 5000, amount_paid: 5000, amount_due: 0,
      payment_synced_at: new Date(String(changes[0].payment_synced_at)).toISOString(),
    });
    assert.equal(invoices[0].kind, "deposit");
    assert.equal((await run("overdue")).changes[0].payment_status, "overdue");
  });

  it("does not zero the payment summary when only quotes are linked", async () => {
    const { result, changes } = await run("quote-only");
    assert.deepEqual(result, { ok: true, invoices: 0, quotes: 1 });
    assert.deepEqual(changes, []);
  });

  for (const failure of ["project-read", "truncated", "final-read", "invalid", "wrong-id", "quote-timeout",
    "ops_xero_invoice_links", "ops_xero_quote_links", "ops_projects"]) {
    it(`preserves totals and sync time on ${failure}`, async () => {
      const { result, changes } = await run(failure);
      assert.equal(result.ok, false);
      assert.deepEqual(changes, []);
    });
  }
});
