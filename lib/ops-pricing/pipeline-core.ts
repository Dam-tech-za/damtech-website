/**
 * The pure part of the quote pipeline: from a calculator result to the facts
 * the authority matrix needs, the review, and the inbox summary. No database
 * and no network here, so every step is testable.
 */
import { decideAuthority, type AuthorityDecision, type AuthorityRule, type QuoteFacts } from "./authority.ts";
import { reviewQuote, type ReviewResult } from "./review.ts";

/** Flags a person (or the enquiry form) supplies; the rest are derived. */
export const REQUEST_FLAGS = ["tender_or_boq", "sla_or_legal", "out_of_scope", "revision_of_sent_quote", "price_equals_list", "courier_priced"] as const;
export type RequestFlag = (typeof REQUEST_FLAGS)[number];

export type CalcOutput = {
  status?: string;
  input?: { one_way_km?: string | number };
  totals?: { total_excl_vat?: string | number; vat?: string | number; total_incl_vat?: string | number; discount?: string | number };
  profitability?: { gross_profit?: string | number; gross_profit_pct?: string | number };
  crew?: { site_establishment_days?: string | number; days_on_site?: string | number };
  site_establishment?: { days?: string | number };
  xero_quote?: { reference?: string | null; lines?: { description?: string; quantity?: string | number; unit_amount?: string | number; line_amount?: string | number }[] };
  exceptions?: { code?: string; severity?: string; message?: string }[];
};

export type PipelineRequest = {
  /** What the customer said, for the size check. */
  text?: string;
  /** A price the customer saw or ordered at, incl. VAT. */
  customer_price_incl_vat?: number | null;
  flags?: RequestFlag[];
  /** Reservoir only: whether the size is on the standard list (worked out from the parameters). */
  standard_size?: boolean;
};

export type PipelineResult = {
  review: ReviewResult;
  facts: QuoteFacts;
  authority: AuthorityDecision;
  summary: { total_incl_vat: number; gp_pct: number | null; gp_per_site_day: number | null; distance_km: number | null };
};

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** The calculator's own lines in the shape `reviewQuote` reads (Xero is not involved yet). */
export function calcAsQuote(out: CalcOutput) {
  return {
    number: null,
    title: out.xero_quote?.reference ?? null,
    status: "DRAFT",
    expiry_date: "set on the Xero draft",
    subtotal: out.totals?.total_excl_vat ?? 0,
    tax: out.totals?.vat ?? 0,
    total: out.totals?.total_incl_vat ?? 0,
    lines: (out.xero_quote?.lines ?? []).map((l) => ({ ...l, tax_type: "OUTPUT3" })),
  };
}

/** Site days for GP per site day: reservoir crew days, else the site establishment days. */
function siteDays(out: CalcOutput): number | null {
  const d = num(out.crew?.site_establishment_days) ?? num(out.crew?.days_on_site) ?? num(out.site_establishment?.days);
  return d && d > 0 ? d : null;
}

export function runPipelineCore(args: {
  engine: string;
  output: CalcOutput;
  request: PipelineRequest;
  rules: AuthorityRule[];
  autoSendEnabled: boolean;
  minimumGpPct: number;
}): PipelineResult {
  const { engine, output, request } = args;
  const review = reviewQuote(calcAsQuote(output), output as never, { incl: request.customer_price_incl_vat ?? null, request: request.text });
  const codes = new Set((output.exceptions ?? []).map((e) => e.code));
  const total = num(output.totals?.total_incl_vat) ?? 0;
  const gpPct = num(output.profitability?.gross_profit_pct);
  const gp = num(output.profitability?.gross_profit);
  const days = siteDays(output);
  const km = num(output.input?.one_way_km);

  const flags = new Set<string>(request.flags ?? []);
  if (review.verdict === "PASS") flags.add("review_pass");
  if (review.findings.some((f) => f.check === "request_total" || f.check === "request_total_excl")) flags.add("customer_price_mismatch");
  if (review.findings.some((f) => f.severity === "error")) flags.add("unexplained_review_discrepancy");
  if (codes.has("EXPIRED_RATE")) flags.add("expired_supplier_rate");
  if ((num(output.totals?.discount) ?? 0) !== 0) flags.add("discount");
  // The engines price at their target; they raise GP_BELOW_MIN (or drift) when a job falls short.
  const belowTarget = codes.has("GP_BELOW_MIN") || codes.has("SCALE_DRIFT") || (gpPct !== null && gpPct < args.minimumGpPct);
  flags.add(belowTarget ? "gp_below_target" : "gp_at_target");
  if (!flags.has("tender_or_boq")) flags.add("not_tender");
  if (request.standard_size) flags.add("standard_size");

  const facts: QuoteFacts = {
    product: engine,
    total_incl_vat: total,
    one_way_km: km,
    gp_per_site_day: gp !== null && days ? Math.round((gp / days) * 100) / 100 : null,
    flags: [...flags].sort(),
  };
  let authority = decideAuthority(args.rules, facts, args.autoSendEnabled);
  if (output.status === "BLOCKED") {
    const blocks = (output.exceptions ?? []).filter((e) => e.severity === "block").map((e) => e.message ?? e.code ?? "");
    authority = { ...authority, decision: "inbox", reasons: [`The calculator blocked this quote: ${blocks.join(" ") || "see the exceptions"}`, ...authority.reasons] };
  }
  return { review, facts, authority, summary: { total_incl_vat: total, gp_pct: gpPct, gp_per_site_day: facts.gp_per_site_day ?? null, distance_km: km } };
}
