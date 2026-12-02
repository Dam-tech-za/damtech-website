/**
 * Authority matrix: who may send a quote without a full-access admin.
 * Ordered rules (ops_authority_rules), first match wins. An auto_send match
 * only sends when the global kill switch (ops_rules.auto_send_enabled) is on;
 * otherwise the quote goes to the approval inbox with the reason recorded, and
 * the "would have auto-sent" decision is kept for shadow mode.
 */

export type AuthorityRule = {
  id: string;
  position: number;
  name: string;
  product: string | null;
  conditions: {
    any?: string[];
    all?: string[];
    max_total_incl_vat?: number;
    max_one_way_km?: number;
    or_min_gp_per_site_day?: number;
  };
  action: "auto_send" | "inbox";
  enabled: boolean;
};

/** What the pipeline knows about a priced quote. Flags are plain words (see FLAG_LABELS). */
export type QuoteFacts = {
  product: string;
  total_incl_vat: number;
  one_way_km?: number | null;
  gp_per_site_day?: number | null;
  flags: string[];
};

export type AuthorityDecision = {
  decision: "auto_send" | "inbox";
  /** The rule's own outcome before the kill switch (for shadow mode). */
  rule_action: "auto_send" | "inbox";
  rule_id: string | null;
  rule_name: string;
  /** Plain-language reasons the quote needs a person. Empty only for an auto-send. */
  reasons: string[];
};

export const FLAG_LABELS: Record<string, string> = {
  tender_or_boq: "It is a tender or BOQ",
  sla_or_legal: "It involves an SLA, contract or legal terms",
  out_of_scope: "It includes out-of-scope work",
  discount: "A discount is applied",
  gp_below_target: "Gross profit is below the target",
  expired_supplier_rate: "A supplier rate has expired",
  customer_price_mismatch: "The customer quoted a different price",
  revision_of_sent_quote: "It revises a quote that was already sent",
  unexplained_review_discrepancy: "The review found a discrepancy no rule explains",
  review_pass: "the review passes",
  courier_priced: "the courier is priced",
  standard_size: "it is a standard size",
  gp_at_target: "gross profit is at target",
  not_tender: "it is not a tender",
  price_equals_list: "the price equals the list price",
};

const label = (flag: string) => FLAG_LABELS[flag] ?? flag.replaceAll("_", " ");

function productMatches(rule: AuthorityRule, product: string): boolean {
  if (!rule.product) return true;
  return rule.product.split(",").map((p) => p.trim()).includes(product);
}

/** Unmet conditions of a rule, in words; empty when the rule matches. */
export function unmetConditions(rule: AuthorityRule, facts: QuoteFacts): string[] {
  const c = rule.conditions ?? {};
  const has = new Set(facts.flags);
  const out: string[] = [];
  if (c.any && c.any.length && !c.any.some((f) => has.has(f))) out.push("none of its triggers apply");
  for (const f of c.all ?? []) if (!has.has(f)) out.push(`not met: ${label(f)}`);
  if (c.max_total_incl_vat !== undefined && !(facts.total_incl_vat <= c.max_total_incl_vat)) {
    out.push(`total R${Math.round(facts.total_incl_vat).toLocaleString("en-ZA")} is over R${c.max_total_incl_vat.toLocaleString("en-ZA")}`);
  }
  if (c.max_one_way_km !== undefined) {
    const km = facts.one_way_km ?? 0;
    const nearEnough = km <= c.max_one_way_km;
    const paysEnough = c.or_min_gp_per_site_day !== undefined && (facts.gp_per_site_day ?? 0) >= c.or_min_gp_per_site_day;
    if (!nearEnough && !paysEnough) {
      out.push(
        `site is ${Math.round(km)} km away (over ${c.max_one_way_km} km)` +
          (c.or_min_gp_per_site_day !== undefined ? ` and gross profit per site day is under R${c.or_min_gp_per_site_day.toLocaleString("en-ZA")}` : ""),
      );
    }
  }
  return out;
}

export function decideAuthority(rules: AuthorityRule[], facts: QuoteFacts, autoSendEnabled: boolean): AuthorityDecision {
  const ordered = rules.filter((r) => r.enabled).sort((a, b) => a.position - b.position);
  for (const rule of ordered) {
    if (!productMatches(rule, facts.product)) continue;
    if (unmetConditions(rule, facts).length) continue;
    if (rule.action === "inbox") {
      const triggered = (rule.conditions.any ?? []).filter((f) => facts.flags.includes(f)).map(label);
      // the default rule matches everything: explain which auto-send rule failed and why
      const why = triggered.length
        ? triggered
        : ordered
            .filter((r) => r.action === "auto_send" && r.product && productMatches(r, facts.product))
            .flatMap((r) => unmetConditions(r, facts).map((u) => `${r.name}: ${u}`));
      return { decision: "inbox", rule_action: "inbox", rule_id: rule.id, rule_name: rule.name, reasons: why.length ? why : [`No auto-send rule covers ${facts.product}`] };
    }
    if (!autoSendEnabled) {
      return { decision: "inbox", rule_action: "auto_send", rule_id: rule.id, rule_name: rule.name, reasons: [`Auto-send is switched off (would have been sent under "${rule.name}")`] };
    }
    return { decision: "auto_send", rule_action: "auto_send", rule_id: rule.id, rule_name: rule.name, reasons: [] };
  }
  return { decision: "inbox", rule_action: "inbox", rule_id: null, rule_name: "No rule matched", reasons: ["No authority rule matched this quote"] };
}
