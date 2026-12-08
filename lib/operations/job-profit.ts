/**
 * Job profit per project (PROVISIONAL GP). Pure, all money in integer cents.
 *
 * - Invoiced ex VAT = sum of the project's Xero invoices incl. VAT (voided,
 *   deleted and draft left out; credit notes subtracted) ÷ 1.15, to the cent.
 * - Costs = ops_material_orders.cost_excl_vat, cancelled orders left out.
 * - GP = invoiced − costs. Crew days = South African calendar days covered by
 *   the project's "project" bookings (not cancelled); site days = crew days.
 * - Labour = crew days × labour rate; overhead = site days × overhead rate.
 * - Surplus = GP − labour − overhead.
 * Read-only: nothing here writes anywhere.
 */

export type JobProject = {
  id: string;
  title: string;
  customer_name: string | null;
  xero_quote_numbers: string[] | null;
  stage: string | null;
  completed_at: string | null;
};
export type JobOrder = { project_id: string | null; cost_excl_vat: string | number | null; status: string | null };
export type JobInvoice = { project_id: string | null; total_incl_vat: string | number | null; xero_status: string | null; kind: string | null };
export type JobBooking = { project_id: string | null; kind: string | null; status: string | null; start_at: string; end_at: string };

export type JobRates = { labourPerCrewDayCents: number; overheadPerSiteDayCents: number };
// Rates live only in company_settings (this repository is public); null = not set, so labour,
// overhead and surplus are not shown.

export const GP_TARGET_PCT = { low: 40, high: 50, red: 25 } as const;
export const LARGE_JOB_CENTS = 15_000_000; // R150,000 ex VAT
export const MIN_SURPLUS_PER_SITE_DAY_CENTS = 1_000_000; // R10,000 (policy 14)

export type GpBand = "red" | "amber" | "ok";

export type JobProfitRow = {
  projectId: string;
  title: string;
  customer: string;
  quoteNumbers: string[];
  completed: boolean;
  provisional: boolean;
  costsMissing: boolean;
  orderCount: number;
  invoicedExVatCents: number;
  costCents: number;
  gpCents: number;
  gpPct: number | null;
  gpBand: GpBand | null;
  crewDays: number;
  labourCents: number | null;
  overheadCents: number | null;
  surplusCents: number | null;
  surplusPerSiteDayCents: number | null;
  largeJob: boolean;
  belowSiteDayMinimum: boolean;
};

/** "1234.56" / 1234.56 -> 123456 cents, without floating-point drift. */
export function toCents(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === "") return 0;
  const text = typeof value === "number" ? value.toFixed(2) : String(value).trim();
  const m = /^(-)?(\d+)(?:\.(\d{0,2})\d*)?$/.exec(text);
  if (!m) return 0;
  const cents = Number(m[2]) * 100 + Number((m[3] ?? "").padEnd(2, "0"));
  return m[1] ? -cents : cents;
}

/** Incl. VAT cents -> ex VAT cents (÷ 1.15), rounded half up to the cent. */
export function exVatCents(inclCents: number): number {
  // inclCents / 1.15 == inclCents * 20 / 23; integer maths, round half up.
  const sign = inclCents < 0 ? -1 : 1;
  const n = Math.abs(inclCents) * 20;
  return sign * Math.floor((n + 11) / 23);
}

const SA_DATE = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Johannesburg" });

/** Distinct South African dates covered by [start, end). */
export function bookingDates(startIso: string, endIso: string): string[] {
  const start = Date.parse(startIso);
  const end = Date.parse(endIso);
  if (!(end > start)) return [];
  const dates = new Set<string>();
  for (let t = start; t < end; t += 3_600_000) dates.add(SA_DATE.format(new Date(t)));
  dates.add(SA_DATE.format(new Date(end - 1)));
  return [...dates];
}

function gpBand(pct: number | null): GpBand | null {
  if (pct === null) return null;
  if (pct < GP_TARGET_PCT.red) return "red";
  if (pct < GP_TARGET_PCT.low) return "amber";
  return "ok";
}

const VOID_INVOICE = new Set(["VOIDED", "DELETED", "DRAFT"]);

export function buildJobProfit(
  projects: JobProject[],
  orders: JobOrder[],
  invoices: JobInvoice[],
  bookings: JobBooking[],
  rates: JobRates | null,
): JobProfitRow[] {
  const rows: JobProfitRow[] = [];
  for (const p of projects) {
    const own = orders.filter((o) => o.project_id === p.id && o.status !== "cancelled");
    const completed = Boolean(p.completed_at) || p.stage === "completed";
    const ownInvoices = invoices.filter((i) => i.project_id === p.id && !VOID_INVOICE.has((i.xero_status ?? "").toUpperCase()));
    // Listed when it has costs, a live invoice, or is completed (to flag missing costs).
    if (!own.length && !ownInvoices.length && !completed) continue;

    const costCents = own.reduce((s, o) => s + toCents(o.cost_excl_vat), 0);
    const inclCents = ownInvoices
      .reduce((s, i) => s + (/(credit)/i.test(i.kind ?? "") ? -1 : 1) * toCents(i.total_incl_vat), 0);
    const invoicedExVatCents = exVatCents(inclCents);
    const gpCents = invoicedExVatCents - costCents;
    const gpPct = invoicedExVatCents > 0 ? Math.round((gpCents * 1000) / invoicedExVatCents) / 10 : null;

    const days = new Set<string>();
    for (const b of bookings) {
      if (b.project_id !== p.id || b.kind !== "project" || b.status === "cancelled") continue;
      for (const d of bookingDates(b.start_at, b.end_at)) days.add(d);
    }
    const crewDays = days.size;
    const labourCents = rates ? crewDays * rates.labourPerCrewDayCents : null;
    const overheadCents = rates ? crewDays * rates.overheadPerSiteDayCents : null;
    const surplusCents = labourCents !== null && overheadCents !== null ? gpCents - labourCents - overheadCents : null;
    const surplusPerSiteDayCents = surplusCents !== null && crewDays > 0 ? Math.round(surplusCents / crewDays) : null;
    const largeJob = invoicedExVatCents > LARGE_JOB_CENTS;
    const costsMissing = completed && own.length === 0;
    const allCostsIn = own.length > 0 && own.every((o) => o.status === "paid");

    rows.push({
      projectId: p.id,
      title: p.title,
      customer: p.customer_name ?? "",
      quoteNumbers: p.xero_quote_numbers ?? [],
      completed,
      provisional: !(completed && allCostsIn),
      costsMissing,
      orderCount: own.length,
      invoicedExVatCents,
      costCents,
      gpCents,
      gpPct,
      gpBand: gpBand(gpPct),
      crewDays,
      labourCents,
      overheadCents,
      surplusCents,
      surplusPerSiteDayCents,
      largeJob,
      belowSiteDayMinimum: largeJob && surplusPerSiteDayCents !== null && surplusPerSiteDayCents < MIN_SURPLUS_PER_SITE_DAY_CENTS,
    });
  }
  return rows.sort((a, b) => a.customer.localeCompare(b.customer) || a.title.localeCompare(b.title));
}

export type JobProfitGroup = { customer: string; rows: JobProfitRow[]; total: Pick<JobProfitRow, "invoicedExVatCents" | "costCents" | "gpCents" | "gpPct" | "gpBand"> | null };

/** Rows grouped by customer; a subtotal when a customer has more than one project (e.g. two quotes for one site). */
export function groupByCustomer(rows: JobProfitRow[]): JobProfitGroup[] {
  const groups = new Map<string, JobProfitRow[]>();
  for (const r of rows) groups.set(r.customer, [...(groups.get(r.customer) ?? []), r]);
  return [...groups].map(([customer, list]) => {
    if (list.length < 2) return { customer, rows: list, total: null };
    const invoicedExVatCents = list.reduce((s, r) => s + r.invoicedExVatCents, 0);
    const costCents = list.reduce((s, r) => s + r.costCents, 0);
    const gpCents = invoicedExVatCents - costCents;
    const gpPct = invoicedExVatCents > 0 ? Math.round((gpCents * 1000) / invoicedExVatCents) / 10 : null;
    return { customer, rows: list, total: { invoicedExVatCents, costCents, gpCents, gpPct, gpBand: gpBand(gpPct) } };
  });
}

/** 12345678 -> "R123,456.78" (accountant style). */
export function formatRandCents(cents: number): string {
  const sign = cents < 0 ? "−" : "";
  const abs = Math.abs(cents);
  const rand = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${sign}R${rand}.${String(abs % 100).padStart(2, "0")}`;
}
