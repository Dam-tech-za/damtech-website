/**
 * Xero quote status → enquiry list. Reads quotes through the bridge (website
 * key, read only) and keeps rfqs.xero_quote_status in step:
 * - linked by xero_quote_id, or by quote number when only the number is known;
 * - SENT moves an enquiry that is still being worked on to quote_sent;
 * - DECLINED closes it; ACCEPTED and INVOICED only update the Xero status;
 * - a SENT/ACCEPTED/INVOICED quote with no enquiry (sent straight from Xero)
 *   gets a new enquiry with source "xero_import", so nothing is missed.
 * Never moves an enquiry out of closed, spam, archived or converted.
 */
import type { XeroBridgeClient, XeroQuoteSummary } from "../operations/xero-bridge.ts";
import { readAllPages } from "../operations/xero-bridge.ts";

export const SYNCED_XERO_STATUSES = ["SENT", "ACCEPTED", "DECLINED", "INVOICED"] as const;

/** Statuses that mean "still being worked on": a sent quote moves these to quote_sent. */
const BEFORE_QUOTE = new Set(["new", "reviewing", "site_measurement_required", "information_required", "ready_for_quote"]);
/** Never moved by the sync. */
const FINAL = new Set(["closed", "spam", "archived", "converted"]);

export type RfqLink = {
  id: string;
  status: string;
  xero_quote_id: string | null;
  xero_quote_number: string | null;
  xero_quote_status: string | null;
};

export type RfqPatch = { xero_quote_id?: string; xero_quote_number?: string; xero_quote_status?: string; status?: string };
export type PlannedUpdate = { rfq_id: string; quote_number: string; patch: RfqPatch; from_status: string | null; to_status: string };

export type StatusPlan = { updates: PlannedUpdate[]; imports: XeroQuoteSummary[] };

export function planStatusSync(quotes: XeroQuoteSummary[], rfqs: RfqLink[], importFrom: string): StatusPlan {
  const byId = new Map(rfqs.filter((r) => r.xero_quote_id).map((r) => [r.xero_quote_id!, r]));
  const byNumber = new Map(
    rfqs.filter((r) => !r.xero_quote_id && r.xero_quote_number).map((r) => [r.xero_quote_number!.trim().toUpperCase(), r]),
  );
  const updates: PlannedUpdate[] = [];
  const imports: XeroQuoteSummary[] = [];
  // A quote can appear once per status list; keep the latest-looking one per id.
  const seen = new Set<string>();
  for (const q of quotes) {
    if (seen.has(q.id)) continue;
    seen.add(q.id);
    const rfq = byId.get(q.id) ?? byNumber.get(q.number.trim().toUpperCase());
    if (!rfq) {
      if (q.status !== "DECLINED" && (q.date ?? "") >= importFrom) imports.push(q);
      continue;
    }
    const patch: RfqPatch = {};
    if (rfq.xero_quote_id !== q.id) patch.xero_quote_id = q.id;
    if ((rfq.xero_quote_number ?? "") !== q.number) patch.xero_quote_number = q.number;
    if (rfq.xero_quote_status !== q.status) patch.xero_quote_status = q.status;
    if (!FINAL.has(rfq.status)) {
      if (q.status === "DECLINED") patch.status = "closed";
      else if (BEFORE_QUOTE.has(rfq.status)) patch.status = "quote_sent";
    }
    if (Object.keys(patch).length) {
      updates.push({ rfq_id: rfq.id, quote_number: q.number, patch, from_status: rfq.xero_quote_status, to_status: q.status });
    }
  }
  return { updates, imports };
}

export type StatusSyncStore = {
  linkedRfqs(): Promise<RfqLink[]>;
  updateRfq(id: string, patch: RfqPatch & { xero_quote_allocated_at?: string }): Promise<void>;
  /** New enquiry for a quote sent straight from Xero. Returns its number, or null if it already exists. */
  importQuote(quote: XeroQuoteSummary): Promise<string | null>;
  logEvent(rfqId: string, message: string, detail: Record<string, unknown>): Promise<void>;
};

export type StatusSyncResult = { quotes_seen: number; updated: number; imported: number; errors: string[]; truncated: boolean };

export async function runRfqQuoteStatusSync(
  bridge: Pick<XeroBridgeClient, "call">,
  store: StatusSyncStore,
  options: { dateFrom: string; importFrom: string },
): Promise<StatusSyncResult> {
  const quotes: XeroQuoteSummary[] = [];
  let truncated = false;
  for (const status of SYNCED_XERO_STATUSES) {
    const pages = await readAllPages((page) => bridge.call<XeroQuoteSummary[]>("get_quotes", { status, date_from: options.dateFrom, page }));
    truncated ||= pages.truncated;
    quotes.push(...pages.rows);
  }
  const plan = planStatusSync(quotes, await store.linkedRfqs(), options.importFrom);
  const errors: string[] = [];
  let updated = 0;
  for (const u of plan.updates) {
    try {
      await store.updateRfq(u.rfq_id, u.patch.xero_quote_id ? { ...u.patch, xero_quote_allocated_at: new Date().toISOString() } : u.patch);
      if (u.patch.xero_quote_status) {
        await store.logEvent(u.rfq_id, `Xero quote ${u.quote_number}: ${u.from_status ?? "not linked"} → ${u.to_status}`, {
          xero_status_from: u.from_status,
          xero_status_to: u.to_status,
          rfq_status: u.patch.status ?? null,
        });
      }
      updated += 1;
    } catch (error) {
      errors.push(`${u.quote_number}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  let imported = 0;
  for (const q of plan.imports) {
    try {
      if (await store.importQuote(q)) imported += 1;
    } catch (error) {
      errors.push(`${q.number}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (truncated) errors.push("More than 500 quotes in one status; older ones were not read.");
  return { quotes_seen: quotes.length, updated, imported, errors, truncated };
}
