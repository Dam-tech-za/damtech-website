import type { SupabaseClient } from "@supabase/supabase-js";
import { summarisePayment } from "./payment.ts";
import type { XeroBridgeClient, XeroInvoiceSummary, XeroQuoteSummary } from "./xero-bridge.ts";

type RefreshResult = { ok: true; invoices: number; quotes: number } | { ok: false; message: string };

const readFailed = { ok: false, message: "Could not check all linked Xero documents. Refresh again." } as const;
const saveFailed = { ok: false, message: "Project totals were not refreshed. Reload and try again." } as const;

export function validSalesInvoice(x: XeroInvoiceSummary, expected: string): boolean {
  return x?.id?.toLowerCase() === expected.toLowerCase() && x.type === "ACCREC" &&
    ["DRAFT", "SUBMITTED", "DELETED", "VOIDED", "AUTHORISED", "PAID"].includes(x.status) &&
    [x.total, x.amount_paid, x.amount_due].every(Number.isFinite);
}

/**
 * Stage all bridge reads before updating any cached document. Only publish the
 * project payment summary once every link was saved and verified. Individual
 * link writes can be retried without replacing user-picked kinds or labels.
 */
export async function refreshProjectXeroCache(
  db: SupabaseClient,
  bridge: XeroBridgeClient,
  projectId: string,
  today: string,
  attached?: XeroInvoiceSummary,
): Promise<RefreshResult> {
  const now = new Date().toISOString();
  const [invoices, quotes, project] = await Promise.all([
    db.from("ops_xero_invoice_links").select("id, xero_invoice_id", { count: "exact" }).eq("project_id", projectId),
    db.from("ops_xero_quote_links").select("id, xero_quote_id", { count: "exact" }).eq("project_id", projectId),
    db.from("ops_projects").select("quoted_total_incl_vat, updated_at").eq("id", projectId).single(),
  ]);
  if (project.error || !project.data || invoices.error || !invoices.data || quotes.error || !quotes.data ||
      invoices.data.length !== invoices.count || quotes.data.length !== quotes.count) return readFailed;

  const invoiceRows = new Map<string, XeroInvoiceSummary>();
  const quoteRows = new Map<string, XeroQuoteSummary>();
  try {
    for (const link of invoices.data) {
      const x = attached && attached.id.toLowerCase() === link.xero_invoice_id
        ? attached
        : await bridge.call<XeroInvoiceSummary>("get_invoice", { invoice_id: link.xero_invoice_id });
      if (!validSalesInvoice(x, link.xero_invoice_id)) return readFailed;
      invoiceRows.set(link.id, x);
    }
    for (const link of quotes.data) {
      const q = await bridge.call<XeroQuoteSummary>("get_quote", { quote_id: link.xero_quote_id });
      if (q?.id?.toLowerCase() !== link.xero_quote_id || !q.status ||
          (q.total !== null && !Number.isFinite(q.total))) return readFailed;
      quoteRows.set(link.id, q);
    }
  } catch {
    return readFailed;
  }

  for (const [id, q] of quoteRows) {
    const saved = await db.from("ops_xero_quote_links")
      .update({ xero_status: q.status, total_incl_vat: q.total, last_synced_at: now })
      .eq("id", id).eq("project_id", projectId).eq("xero_quote_id", q.id).select("id").single();
    if (saved.error || !saved.data) return saveFailed;
  }
  for (const [id, x] of invoiceRows) {
    const saved = await db.from("ops_xero_invoice_links").update({
      invoice_number: x.number,
      reference: x.reference,
      xero_status: x.status,
      total_incl_vat: x.total,
      amount_paid: x.amount_paid,
      amount_due: x.amount_due,
      invoice_date: x.date,
      due_date: x.due_date,
      last_synced_at: now,
    }).eq("id", id).eq("project_id", projectId).eq("xero_invoice_id", x.id).select("id").single();
    if (saved.error || !saved.data) return saveFailed;
  }

  // An empty invoice list is not evidence that a previously recorded payment is zero.
  if (invoiceRows.size) {
    const fresh = await db.from("ops_xero_invoice_links")
      .select("id, xero_invoice_id, last_synced_at", { count: "exact" }).eq("project_id", projectId);
    if (fresh.error || !fresh.data || fresh.count !== invoiceRows.size || fresh.data.length !== invoiceRows.size ||
        fresh.data.some(row => invoiceRows.get(row.id)?.id.toLowerCase() !== row.xero_invoice_id ||
          Date.parse(row.last_synced_at) !== Date.parse(now))) return saveFailed;

    const summary = summarisePayment([...invoiceRows.values()], project.data.quoted_total_incl_vat, today);
    const saved = await db.from("ops_projects").update({
      payment_status: summary.status,
      amount_invoiced: summary.invoiced,
      amount_paid: summary.paid,
      amount_due: summary.due,
      payment_synced_at: now,
    }).eq("id", projectId).eq("updated_at", project.data.updated_at).select("id").single();
    if (saved.error || !saved.data) return saveFailed;
  }
  return { ok: true, invoices: invoiceRows.size, quotes: quoteRows.size };
}
