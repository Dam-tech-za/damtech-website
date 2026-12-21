import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  attentionBadgeCount,
  buildAttentionItems,
  formatAttentionBadge,
  type AttentionCounts,
} from "./attention.ts";

const base: AttentionCounts = {
  newEnquiries: 2,
  oldestNewSubmittedAt: null,
  informationRequired: 0,
  siteMeasurement: 0,
  readyForQuote: 0,
  ordersAwaitingInvoice: 0,
  failedEmails: 0,
  failedEmailHref: null,
  quotesAwaitingApproval: 0,
  quotesExpiringSoon: 0,
};

describe("overview needs attention", () => {
  it("gives every item one action", () => {
    const items = buildAttentionItems(base);
    assert.equal(items.length, 1);
    assert.equal(items[0].action, "Reply");
  });

  it("leaves out Operations items for roles that don't load them", () => {
    assert.ok(!buildAttentionItems(base).some((i) => i.id.startsWith("ops-")));
  });

  it("adds overdue project steps, unmatched Xero and excludes payment alerts", () => {
    const items = buildAttentionItems({ ...base, opsOverdueActions: 3, opsNoNextAction: 0, opsSupplierOrders: 1, unmatchedXero: 2, overdueDebtors: 39635 });
    const ids = items.map((i) => i.id);
    assert.ok(ids.includes("ops-overdue"));
    assert.ok(!ids.includes("ops-no-next"));
    assert.ok(ids.includes("ops-orders"));
    assert.ok(ids.includes("unmatched-xero"));
    assert.ok(!ids.includes("overdue-debtors"));
  });

  it("says when an Operations count could not load instead of hiding it", () => {
    const items = buildAttentionItems({ ...base, unmatchedXero: null });
    assert.equal(items.find((i) => i.id === "unmatched-xero")?.tone, "unavailable");
  });

  it("counts only personal assignments and urgent delivery blockers", () => {
    const items = buildAttentionItems({ ...base, opsOverdueActions: 3, unmatchedXero: 2 });
    assert.equal(attentionBadgeCount(items), 0);
    const urgent = buildAttentionItems({ ...base, assignedDue: 3, failedEmails: 1, ordersAwaitingInvoice: null,
      quotesAwaitingApproval: 2, quotesExpiringSoon: 4, overdueDebtors: 44, oldestNewSubmittedAt: "2020-01-01" });
    assert.equal(attentionBadgeCount(urgent), 2);
    assert.equal(urgent.find(i => i.id === "assigned-due")?.href, "/admin/today/?assigned=1#dt-due");
    assert.ok(!urgent.some(i => i.href.startsWith("/admin/quotes/")));
    assert.equal(formatAttentionBadge(3), "3");
    assert.equal(formatAttentionBadge(0), "");
    assert.equal(formatAttentionBadge(120), "99+");
  });
});
