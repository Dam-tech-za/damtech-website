/**
 * Quote review: port of `tools/quote_review.py` (operations repository).
 * Compares a drafted quote with (1) the calculator result and (2) what the
 * customer asked or ordered. Deterministic; no judgement in the arithmetic.
 * PASS when no finding is an error or a discrepancy.
 */
import { D, Dec, R } from "./core.ts";

export const CUSTOM_THEME = "97c0efa0-72f2-46f2-9283-d505831d6231";
const VAT = new Dec("0.15");
const CENT = new Dec("0.01");
const BANK_WORDS = /\b(account no|branch code|acc(ount)? number|swift)\b/i;

export type ReviewSeverity = "error" | "warn" | "info" | "discrepancy";
export type ReviewFinding = { check: string; severity: ReviewSeverity; message: string };
export type ReviewResult = { quote_number: string | null; total_incl_vat: string; total_excl_vat: string; verdict: "PASS" | "DISCREPANCY"; findings: ReviewFinding[] };

/** The drafted quote, in the shape the Xero bridge `get_quote` returns. */
export type ReviewQuote = {
  number?: string | null;
  title?: string | null;
  summary?: string | null;
  terms?: string | null;
  status?: string | null;
  branding_theme_id?: string | null;
  expiry_date?: string | null;
  subtotal?: string | number;
  tax?: string | number;
  total?: string | number;
  lines?: { description?: string; quantity?: string | number; unit_amount?: string | number; line_amount?: string | number; tax_type?: string | null }[];
};
export type ReviewCalc = {
  status?: string;
  totals?: { total_excl_vat?: string | number };
  xero_quote?: { lines?: { line_amount?: string | number; amount?: string | number }[] };
  exceptions?: { code?: string; message?: string }[];
};

const money = (x: unknown) => D(x ?? 0).toDecimalPlaces(2, R.HALF_UP);
const txt = (d: Dec) => d.toFixed(2);
const norm = (s: unknown) => String(s ?? "").replace(/\s+/g, " ").trim().toLowerCase();

export function reviewQuote(
  quote: ReviewQuote,
  calc: ReviewCalc | null = null,
  expected: { incl?: string | number | null; excl?: string | number | null; request?: string } = {},
): ReviewResult {
  const f: ReviewFinding[] = [];
  const add = (check: string, severity: ReviewSeverity, message: string) => f.push({ check, severity, message });
  const lines = quote.lines ?? [];
  const sub = money(quote.subtotal);
  const tax = money(quote.tax);
  const tot = money(quote.total);

  // A. internal consistency of the Xero quote
  const lineSum = lines.reduce((a, l) => a.plus(money(l.line_amount)), new Dec(0));
  if (!lineSum.eq(sub)) add("xero_lines_sum", "error", `Lines add up to R${txt(lineSum)} but the Xero subtotal is R${txt(sub)}.`);
  if (!sub.plus(tax).eq(tot)) add("xero_total", "error", `Subtotal R${txt(sub)} + VAT R${txt(tax)} = R${txt(sub.plus(tax))}, but the Xero total is R${txt(tot)}.`);
  const expVat = money(sub.times(VAT));
  if (tax.minus(expVat).abs().gt(new Dec("0.05").times(Math.max(1, lines.length)))) {
    add("vat_rate", "error", `VAT is R${txt(tax)}; 15% of R${txt(sub)} is R${txt(expVat)} (wrong tax type? OUTPUT is the old 14%).`);
  }
  for (const l of lines) {
    if (l.tax_type && l.tax_type !== "OUTPUT3") add("tax_type", "error", `Line '${l.description}' has tax_type ${l.tax_type}; every sales line must be OUTPUT3 (15%).`);
    const q = D(l.quantity ?? 0);
    const u = D(l.unit_amount ?? 0);
    const a = money(l.line_amount);
    if (q.lte(0)) add("line_qty", "error", `Line '${l.description}' has quantity ${q.toFixed()}.`);
    else if (money(q.times(u)).minus(a).abs().gt(CENT)) {
      add("line_math", "warn", `Line '${l.description}': ${q.toFixed()} x R${u.toFixed()} = R${txt(money(q.times(u)))}, shown as R${txt(a)} (Inclusive pricing?).`);
    }
  }

  // B. house rules
  if (quote.branding_theme_id && quote.branding_theme_id !== CUSTOM_THEME) add("theme", "error", `Branding theme ${quote.branding_theme_id} is not the custom 'Custom Damtech Linings' theme.`);
  if ((quote.title ?? "").length > 100) add("title", "error", "Title is over 100 characters.");
  if (!quote.expiry_date) add("expiry", "warn", "No expiry date.");
  if (quote.status !== undefined && quote.status !== null && quote.status !== "DRAFT") {
    add("status", "warn", `Quote status is ${quote.status}: the review is meant to run on the DRAFT before sending.`);
  }
  const jobTerms = (quote.terms ?? "").split("\n\n• An 80% deposit")[0];
  if (BANK_WORDS.test(jobTerms)) add("bank_details", "error", "Banking details appear in the job terms; they belong on the Xero template only.");

  // C. matches the pricing script
  if (calc) {
    const cl = calc.xero_quote?.lines ?? [];
    const cExcl = calc.totals ? money(calc.totals.total_excl_vat) : null;
    if (cExcl !== null && !cExcl.eq(sub)) add("script_total", "error", `Script total R${txt(cExcl)} excl. VAT, Xero quote R${txt(sub)} excl. VAT (difference R${txt(sub.minus(cExcl))}).`);
    const cAmounts = cl.map((x) => money(x.line_amount ?? x.amount ?? 0));
    const xAmounts = lines.map((l) => money(l.line_amount));
    const has = (xs: Dec[], a: Dec) => xs.some((x) => x.eq(a));
    const missing = cAmounts.filter((a) => !has(xAmounts, a)).sort((a, b) => a.comparedTo(b));
    const extra = xAmounts.filter((a) => !has(cAmounts, a)).sort((a, b) => a.comparedTo(b));
    if (missing.length || extra.length) {
      add(
        "script_lines",
        cExcl !== null && cExcl.eq(sub) ? "warn" : "error",
        `Line amounts differ from the script: script-only [${missing.map((a) => `'${txt(a)}'`).join(", ")}], Xero-only [${extra.map((a) => `'${txt(a)}'`).join(", ")}].`,
      );
    }
    if (calc.status === "BLOCKED") add("script_blocked", "error", "The calculator result is BLOCKED; the quote cannot be final.");
    for (const e of calc.exceptions ?? []) if (e.code === "EXPIRED_RATE") add("expired_rate", "info", (e.message ?? "").slice(0, 200));
  }

  // D. matches what the customer asked / ordered
  if (expected.incl !== undefined && expected.incl !== null) {
    const e = money(expected.incl);
    if (!e.eq(tot)) {
      add("request_total", "discrepancy", `Customer saw/ordered R${txt(e)} incl. VAT; Xero quote is R${txt(tot)} incl. VAT (${tot.gt(e) ? "quote is HIGHER" : "quote is LOWER"} by R${txt(tot.minus(e).abs())}).`);
    }
  }
  if (expected.excl !== undefined && expected.excl !== null) {
    const e = money(expected.excl);
    if (!e.eq(sub)) {
      add("request_total_excl", "discrepancy", `Customer saw/ordered R${txt(e)} excl. VAT; Xero quote is R${txt(sub)} excl. VAT (${sub.gt(e) ? "quote is HIGHER" : "quote is LOWER"} by R${txt(sub.minus(e).abs())}).`);
    }
  }
  if (expected.request) {
    const text = norm([quote.title ?? "", quote.summary ?? "", quote.terms ?? "", ...lines.map((l) => l.description ?? "")].join(" "));
    for (const m of norm(expected.request).matchAll(/(\d[\d ]{0,6})\s*(?:l\b|litre|liter|kl\b)/g)) {
      const kl = m[1];
      const n = Number(kl.replace(/ /g, ""));
      const kln = n >= 1000 ? Math.floor(n / 1000) : n;
      if (!text.includes(String(kln)) && !text.replace(/ /g, "").includes(String(n))) {
        add("request_size", "discrepancy", `Request mentions ${kl.trim()} L/kL; the quote does not show that size (check the nearest-size note).`);
      }
    }
  }
  const errors = f.filter((x) => x.severity === "error" || x.severity === "discrepancy");
  return { quote_number: quote.number ?? null, total_incl_vat: txt(tot), total_excl_vat: txt(sub), verdict: errors.length ? "DISCREPANCY" : "PASS", findings: f };
}
