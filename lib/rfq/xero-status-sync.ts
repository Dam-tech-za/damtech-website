/**
 * Xero quote status → enquiry list. Reads quotes through the bridge (website
 * key, read only) and keeps the enquiries in step:
 * - one enquiry can carry several quotes (options A/B, revisions v2) in
 *   rfq_xero_quotes; rfqs.xero_quote_* stays the main quote;
 * - main quote: SENT moves an enquiry that is still being worked on to
 *   quote_sent, DECLINED closes it, ACCEPTED and INVOICED only update the
 *   Xero status;
 * - other quotes on the enquiry: their own status is tracked; a sent one can
 *   move the enquiry to quote_sent, but a declined option never closes it;
 * - a quote with no enquiry is attached, in this order, to: the enquiry whose
 *   RFQ number is in the quote's title or reference; the enquiry whose notes
 *   or description name the quote number; the open enquiry with the same
 *   customer email; the same customer's open enquiry (by name) from the last
 *   30 days. Only then does it get a new enquiry ("xero_import");
 * - test contacts are skipped.
 * Never moves an enquiry out of closed, spam, archived or converted.
 */
import type { XeroBridgeClient, XeroQuoteSummary } from "../operations/xero-bridge.ts";
import { readAllPages } from "../operations/xero-bridge.ts";
import { mapXeroContact } from "../operations/xero-contact.ts";

export const SYNCED_XERO_STATUSES = ["SENT", "ACCEPTED", "DECLINED", "INVOICED"] as const;

/** Statuses that mean "still being worked on": a sent quote moves these to quote_sent. */
const BEFORE_QUOTE = new Set(["new", "reviewing", "site_measurement_required", "information_required", "ready_for_quote"]);
/** Never moved by the sync. */
const FINAL = new Set(["closed", "spam", "archived", "converted"]);
/** A quote for the same customer attaches to an open enquiry created this many days before it. */
export const SAME_CUSTOMER_DAYS = 30;
/** Xero detail lookups (quote + contact) per run, for quotes the cheap matches could not place. */
export const MAX_DETAIL_LOOKUPS = 10;

export type RfqLink = {
  id: string;
  status: string;
  xero_quote_id: string | null;
  xero_quote_number: string | null;
  xero_quote_status: string | null;
  created_at?: string | null;
  rfq_number?: string | null;
  email?: string | null;
  company_name?: string | null;
  contact_name?: string | null;
  internal_notes?: string | null;
  project_description?: string | null;
};

export type QuoteLink = { rfq_id: string; xero_quote_id: string; quote_number: string | null; status: string | null; is_primary: boolean };
export type LinkUpsert = QuoteLink & { linked_by: "main" | "rfq_number" | "number_in_notes" | "same_email" | "same_customer" | "status" };

/** Extra facts read from Xero for quotes the cheap matches could not place. */
export type QuoteDetails = Map<string, { reference?: string | null; email?: string | null }>;

const RFQ_NUMBER = /RFQ-\d{4}-\d{5}/i;

/** First enquiry number written in a quote's title or reference, if any. */
export function rfqNumberIn(...texts: (string | null | undefined)[]): string | null {
  for (const t of texts) {
    const m = RFQ_NUMBER.exec(t ?? "");
    if (m) return m[0].toUpperCase();
  }
  return null;
}

export type RfqPatch = { xero_quote_id?: string; xero_quote_number?: string; xero_quote_status?: string; status?: string };
export type PlannedUpdate = { rfq_id: string; quote_number: string; patch: RfqPatch; from_status: string | null; to_status: string; note?: string };

export type StatusPlan = { updates: PlannedUpdate[]; links: LinkUpsert[]; imports: XeroQuoteSummary[]; skipped: { number: string; reason: string }[] };

const normNumber = (s: string | null | undefined) => (s ?? "").trim().toUpperCase();
const normName = (s: string | null | undefined) =>
  (s ?? "").toLowerCase().replace(/\b(pty|ltd|cc|\(pty\))\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim();

/** Xero test contacts never become enquiries. */
export function isTestContact(name: string | null | undefined): boolean {
  const n = normName(name);
  return n === "test" || n === "damtech internal test" || /^test\b/.test(n);
}

/** Example, test and spam-test quotes (by title) never become enquiries. */
export function isTestQuoteTitle(title: string | null | undefined): boolean {
  const t = (title ?? "").trim().toLowerCase();
  return t.startsWith("example") || /^test\b/.test(t) || t.includes("(spam test");
}

function mentions(rfq: RfqLink, number: string): boolean {
  if (!number) return false;
  const re = new RegExp(`(^|[^A-Z0-9])${number.replace(/[^A-Z0-9]/g, (c) => `\\${c}`)}([^A-Z0-9]|$)`);
  return re.test(`${rfq.internal_notes ?? ""} ${rfq.project_description ?? ""}`.toUpperCase());
}

function daysBetween(from: string, to: string): number {
  return (Date.parse(to.slice(0, 10)) - Date.parse(from.slice(0, 10))) / 86_400_000;
}

export function planStatusSync(
  quotes: XeroQuoteSummary[],
  rfqs: RfqLink[],
  links: QuoteLink[],
  importFrom: string,
  details: QuoteDetails = new Map(),
): StatusPlan {
  const rfqById = new Map(rfqs.map((r) => [r.id, r]));
  const linkByQuote = new Map(links.map((l) => [l.xero_quote_id, l]));
  const byMainId = new Map(rfqs.filter((r) => r.xero_quote_id).map((r) => [r.xero_quote_id!, r]));
  const byNumber = new Map(rfqs.filter((r) => !r.xero_quote_id && r.xero_quote_number).map((r) => [normNumber(r.xero_quote_number), r]));
  // Enquiries that can still take another quote (not archived, spam etc.).
  const open = rfqs.filter((r) => !FINAL.has(r.status));
  // A revision can follow an accepted or closed enquiry too; never archived or spam rows.
  const nameable = rfqs.filter((r) => r.status !== "archived" && r.status !== "spam");
  const byRfqNumber = new Map(nameable.filter((r) => r.rfq_number).map((r) => [r.rfq_number!.toUpperCase(), r]));
  const plan: StatusPlan = { updates: [], links: [], imports: [], skipped: [] };
  const pendingStatus = new Map<string, PlannedUpdate>();
  const seen = new Set<string>();

  const moveToQuoteSent = (rfq: RfqLink, q: XeroQuoteSummary, note: string) => {
    if (FINAL.has(rfq.status) || !BEFORE_QUOTE.has(rfq.status) || q.status === "DECLINED") return;
    if (pendingStatus.has(rfq.id)) return;
    const u: PlannedUpdate = { rfq_id: rfq.id, quote_number: q.number, patch: { status: "quote_sent" }, from_status: null, to_status: q.status, note };
    pendingStatus.set(rfq.id, u);
    plan.updates.push(u);
    rfq.status = "quote_sent";
  };

  const mainQuote = (rfq: RfqLink, q: XeroQuoteSummary, link: QuoteLink | undefined) => {
    const patch: RfqPatch = {};
    if (rfq.xero_quote_id !== q.id) patch.xero_quote_id = q.id;
    if ((rfq.xero_quote_number ?? "") !== q.number) patch.xero_quote_number = q.number;
    if (rfq.xero_quote_status !== q.status) patch.xero_quote_status = q.status;
    if (!FINAL.has(rfq.status)) {
      if (q.status === "DECLINED") patch.status = "closed";
      else if (BEFORE_QUOTE.has(rfq.status)) patch.status = "quote_sent";
    }
    if (Object.keys(patch).length) {
      plan.updates.push({ rfq_id: rfq.id, quote_number: q.number, patch, from_status: rfq.xero_quote_status, to_status: q.status });
      if (patch.status) rfq.status = patch.status;
      rfq.xero_quote_id = q.id;
      rfq.xero_quote_number = q.number;
      rfq.xero_quote_status = q.status;
    }
    if (!link || link.status !== q.status || link.rfq_id !== rfq.id || !link.is_primary) {
      plan.links.push({ rfq_id: rfq.id, xero_quote_id: q.id, quote_number: q.number, status: q.status, is_primary: true, linked_by: link ? "status" : "main" });
    }
  };

  const otherQuote = (rfq: RfqLink, q: XeroQuoteSummary, link: QuoteLink | undefined, linkedBy: LinkUpsert["linked_by"]) => {
    // An enquiry with no main quote yet takes this one as its main quote.
    if (!rfq.xero_quote_id) {
      if (!link) plan.links.push({ rfq_id: rfq.id, xero_quote_id: q.id, quote_number: q.number, status: q.status, is_primary: true, linked_by: linkedBy });
      mainQuote(rfq, q, link ?? { rfq_id: rfq.id, xero_quote_id: q.id, quote_number: q.number, status: q.status, is_primary: true });
      return;
    }
    if (!link || link.status !== q.status) {
      plan.links.push({ rfq_id: rfq.id, xero_quote_id: q.id, quote_number: q.number, status: q.status, is_primary: false, linked_by: link ? "status" : linkedBy });
    }
    moveToQuoteSent(rfq, q, `Xero quote ${q.number} (${q.status})`);
  };

  // Main quotes first, so an enquiry's status follows its main quote.
  const ordered = [...quotes].sort((a, b) => Number(!byMainId.has(a.id)) - Number(!byMainId.has(b.id)));
  for (const q of ordered) {
    if (seen.has(q.id)) continue;
    seen.add(q.id);
    const number = normNumber(q.number);
    const link = linkByQuote.get(q.id);
    const linkedRfq = link ? rfqById.get(link.rfq_id) : undefined;
    if (link && linkedRfq) {
      if (link.is_primary || linkedRfq.xero_quote_id === q.id) mainQuote(linkedRfq, q, link);
      else otherQuote(linkedRfq, q, link, "status");
      continue;
    }
    const main = byMainId.get(q.id) ?? byNumber.get(number);
    if (main) {
      mainQuote(main, q, link);
      continue;
    }
    if (isTestContact(q.contact)) {
      plan.skipped.push({ number: q.number, reason: "test contact" });
      continue;
    }
    const detail = details.get(q.id);
    // The enquiry number written on the quote (old quotes carry "RFQ-2026-000xx").
    const ref = rfqNumberIn(q.title, detail?.reference);
    const byRef = ref ? byRfqNumber.get(ref) : undefined;
    if (byRef) {
      otherQuote(byRef, q, undefined, "rfq_number");
      continue;
    }
    // Named in an enquiry's notes or description (operations backfill groups options there).
    const named = nameable.find((r) => mentions(r, number));
    if (named) {
      otherQuote(named, q, undefined, "number_in_notes");
      continue;
    }
    // Same customer email (from the Xero contact), most recent open enquiry.
    const email = detail?.email?.trim().toLowerCase();
    const sameEmail = email
      ? open.filter((r) => r.email?.trim().toLowerCase() === email).sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""))[0]
      : undefined;
    if (sameEmail) {
      otherQuote(sameEmail, q, undefined, "same_email");
      continue;
    }
    // Same customer name, open enquiry from the last 30 days before the quote.
    const customer = normName(q.contact);
    const quoteDate = q.date ?? "";
    const sameCustomer = customer && quoteDate
      ? open
          .filter((r) => [r.company_name, r.contact_name].some((n) => normName(n) === customer))
          .filter((r) => r.created_at && daysBetween(r.created_at, quoteDate) >= -1 && daysBetween(r.created_at, quoteDate) <= SAME_CUSTOMER_DAYS)
          .sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""))[0]
      : undefined;
    if (sameCustomer) {
      otherQuote(sameCustomer, q, undefined, "same_customer");
      continue;
    }
    if (isTestQuoteTitle(q.title)) {
      plan.skipped.push({ number: q.number, reason: "example or test quote" });
      continue;
    }
    if (q.status === "DECLINED") {
      plan.skipped.push({ number: q.number, reason: "declined, no enquiry" });
      continue;
    }
    if (quoteDate < importFrom) {
      plan.skipped.push({ number: q.number, reason: "before the import date" });
      continue;
    }
    plan.imports.push(q);
  }
  return plan;
}

export type StatusSyncStore = {
  /** Every enquiry the sync may match: ids, statuses, names, notes. */
  linkedRfqs(): Promise<RfqLink[]>;
  quoteLinks(): Promise<QuoteLink[]>;
  updateRfq(id: string, patch: RfqPatch & { xero_quote_allocated_at?: string }): Promise<void>;
  upsertLink(link: LinkUpsert): Promise<void>;
  /** New enquiry for a quote sent straight from Xero. Returns its number, or null if it already exists. */
  importQuote(quote: XeroQuoteSummary): Promise<string | null>;
  logEvent(rfqId: string, message: string, detail: Record<string, unknown>): Promise<void>;
};

export type StatusSyncResult = { quotes_seen: number; updated: number; linked: number; imported: number; skipped_quotes: number; errors: string[]; truncated: boolean };

const LINK_REASON: Record<LinkUpsert["linked_by"], string> = {
  main: "main quote",
  rfq_number: "the quote carries this enquiry's number",
  number_in_notes: "quote number is in the enquiry notes",
  same_email: "same customer email",
  same_customer: `same customer, open enquiry from the last ${SAME_CUSTOMER_DAYS} days`,
  status: "status",
};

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
  const [rfqs, links] = await Promise.all([store.linkedRfqs(), store.quoteLinks()]);
  // Dry run (on copies: planning updates the rows it is given) to find quotes the
  // cheap matches could not place, or placed by name only. For those, read the
  // quote's reference and the contact's email from Xero, a few per run.
  const firstPass = planStatusSync(quotes, structuredClone(rfqs), links, options.importFrom);
  const weak = [
    ...firstPass.imports,
    ...firstPass.links.filter((l) => l.linked_by === "same_customer").map((l) => quotes.find((q) => q.id === l.xero_quote_id)!),
  ].filter((q, i, all) => q && all.findIndex((x) => x.id === q.id) === i);
  const details: QuoteDetails = new Map();
  for (const q of weak.slice(0, MAX_DETAIL_LOOKUPS)) {
    try {
      const detail = await bridge.call<{ reference?: string | null; contact_id?: string | null }>("get_quote", { quote_id: q.id });
      let email: string | null = null;
      const contactId = detail?.contact_id ?? q.contact_id;
      if (contactId) {
        email = mapXeroContact(await bridge.call<unknown>("get_contact", { contact_id: contactId })).email;
      }
      details.set(q.id, { reference: detail?.reference ?? null, email });
    } catch {
      // Not fatal: the quote falls back to the name match or an import.
    }
  }
  const plan = planStatusSync(quotes, rfqs, links, options.importFrom, details);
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
      } else if (u.patch.status) {
        await store.logEvent(u.rfq_id, `${u.note ?? `Xero quote ${u.quote_number}`}: enquiry moved to ${u.patch.status}`, { rfq_status: u.patch.status });
      }
      updated += 1;
    } catch (error) {
      errors.push(`${u.quote_number}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  let linked = 0;
  for (const l of plan.links) {
    try {
      await store.upsertLink(l);
      if (l.linked_by === "rfq_number" || l.linked_by === "number_in_notes" || l.linked_by === "same_email" || l.linked_by === "same_customer") {
        linked += 1;
        await store.logEvent(l.rfq_id, `Xero quote ${l.quote_number} (${l.status}) added to this enquiry: ${LINK_REASON[l.linked_by]}`, {
          xero_quote_id: l.xero_quote_id,
          linked_by: l.linked_by,
        });
      }
    } catch (error) {
      errors.push(`${l.quote_number}: ${error instanceof Error ? error.message : String(error)}`);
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
  return { quotes_seen: quotes.length, updated, linked, imported, skipped_quotes: plan.skipped.length, errors, truncated };
}
