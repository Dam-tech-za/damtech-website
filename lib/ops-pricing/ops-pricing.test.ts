/**
 * Unit tests for the operations pricing engines with MADE-UP parameters (the real rates live in
 * Supabase and the private operations repository). Parity with the Python calculators is checked
 * separately by scripts/ops-pricing/parity.ts against a local checkout of that repository.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Dec, interpLog, solvePackagePrice, targetGp, ceilInt, roundUp, roundHalfUp, familyParams } from "./core.ts";
import { pricePvc, loadPvcParameters } from "./pvc.ts";
import { runPipelineCore } from "./pipeline-core.ts";
import { mapRfqToInput } from "./rfq-mapping.ts";

const family = {
  version: "test-1",
  gp_scale: { anchors: [{ price: "10000", gp: "0.40" }, { price: "1000000", gp: "0.30" }] },
  waste: { anchors: [{ area: "10", waste: "0.10" }, { area: "1000", waste: "0.05" }] },
  commercial: { vat: "0.15", min_installed_job: "5000", min_supply_job: "1000", validity_days: "14", deposit: "0.8", round_unit_price_places: "2" },
  site: { day_step: "1", min_days: "1", production_m2_day: "100", day_rate: "1000", refer_km_one_way: "500" },
  transport: { crew_rate_per_km_return: "10", truck_rate_per_km_one_way: "20" },
  split: { material_share: { pretoria: "0.5", cape: "0.5" }, status: "TEST" },
  quote_format: { style: "linings", branding_theme: "Test" },
  scope_limits: { supplier_project_quote_above_m2: "5000" },
};
const pvcRaw = {
  ...family,
  materials: {
    liner: {
      roll_width_m: "3", overlap_factor: "0.9", wall_overhang_m: "0.3", ring_waste: "0.05",
      rates: { "550": { cost_per_m2: "50", status: "quoted" }, "850": { cost_per_m2: "70", status: "quoted" } },
      description_550: "PVC 550", description_850: "PVC 850",
    },
  },
};

describe("ops pricing core", () => {
  it("rounds like Python's decimal module", () => {
    assert.equal(ceilInt(new Dec("21.0001")), 22);
    assert.equal(roundUp(new Dec("2.01")).toFixed(), "3");
    assert.equal(roundHalfUp(new Dec("1.005"), 2).toFixed(2), "1.01");
  });
  it("interpolates the GP scale log-linearly and flat outside the anchors", () => {
    const p = familyParams(family);
    assert.equal(interpLog(new Dec(5000), p.scale).toFixed(), "0.4");
    assert.equal(interpLog(new Dec(2000000), p.scale).toFixed(), "0.3");
    assert.equal(interpLog(new Dec(100000), p.scale).toDecimalPlaces(6).toFixed(), "0.35");
  });
  it("solves the package price so price x (1 - GP(price)) equals the cost", () => {
    const p = familyParams(family);
    const cost = new Dec(60000);
    const pkg = solvePackagePrice(cost, p);
    assert.ok(pkg.times(new Dec(1).minus(targetGp(pkg, p))).minus(cost).abs().lt("0.000001"));
  });
});

describe("PVC engine", () => {
  const p = loadPvcParameters(pvcRaw);
  it("prices a supply-only round dam on the GP scale, lines summing to the total", () => {
    const r = pricePvc({ gsm: 550, dam_diameter_m: 10, dam_height_m: 2, one_way_km: 100, region: "pretoria" }, p, "2026-12-01");
    assert.equal(r.status, "READY_FOR_OWNER_APPROVAL");
    const sum = r.xero_quote.lines.reduce((a, l) => a.plus(l.line_amount), new Dec(0));
    assert.equal(sum.toFixed(2), new Dec(r.totals.total_excl_vat).toFixed(2));
    assert.equal(r.xero_quote.lines[0].quantity, "1");
    assert.equal(r.transport.amount, "2000");
  });
  it("blocks an installed job with no distance and rejects unknown fields", () => {
    const r = pricePvc({ gsm: 550, dam_diameter_m: 10, dam_height_m: 2, installed: true }, p, "2026-12-01");
    assert.equal(r.status, "BLOCKED");
    assert.throws(() => pricePvc({ gsm: 550, colour: "blue" }, p, "2026-12-01"), /unknown input field/);
  });
});

import { decideAuthority, type AuthorityRule } from "./authority.ts";
import { reviewQuote } from "./review.ts";

const RULES: AuthorityRule[] = [
  { id: "r0", position: 10, name: "Always to the owner", product: null, conditions: { any: ["discount", "gp_below_target", "tender_or_boq", "customer_price_mismatch"] }, action: "inbox", enabled: true },
  { id: "r1", position: 30, name: "A2 PVC supply only", product: "pvc", conditions: { max_total_incl_vat: 50000, all: ["review_pass", "courier_priced"] }, action: "auto_send", enabled: true },
  { id: "r2", position: 40, name: "A3 Standard reservoir", product: "reservoir", conditions: { max_total_incl_vat: 250000, max_one_way_km: 500, or_min_gp_per_site_day: 10000, all: ["standard_size", "gp_at_target", "review_pass"] }, action: "auto_send", enabled: true },
  { id: "r9", position: 90, name: "Everything else", product: null, conditions: {}, action: "inbox", enabled: true },
];

describe("authority matrix", () => {
  const pvc = { product: "pvc", total_incl_vat: 20000, flags: ["review_pass", "courier_priced"] };
  it("keeps everything in the inbox while auto-send is off, recording what would have happened", () => {
    const d = decideAuthority(RULES, pvc, false);
    assert.equal(d.decision, "inbox");
    assert.equal(d.rule_action, "auto_send");
    assert.match(d.reasons[0], /Auto-send is switched off/);
  });
  it("auto-sends a qualifying PVC quote once switched on, and blocks on an owner trigger first", () => {
    assert.equal(decideAuthority(RULES, pvc, true).decision, "auto_send");
    const d = decideAuthority(RULES, { ...pvc, flags: [...pvc.flags, "discount"] }, true);
    assert.equal(d.decision, "inbox");
    assert.deepEqual(d.reasons, ["A discount is applied"]);
  });
  it("explains why a reservoir falls through to the inbox", () => {
    const d = decideAuthority(RULES, { product: "reservoir", total_incl_vat: 300000, one_way_km: 650, gp_per_site_day: 8000, flags: ["standard_size", "gp_at_target"] }, true);
    assert.equal(d.decision, "inbox");
    assert.equal(d.rule_id, "r9");
    assert.ok(d.reasons.some((r) => /over R250/.test(r)));
    assert.ok(d.reasons.some((r) => /650 km/.test(r)));
    assert.ok(d.reasons.some((r) => /review passes/.test(r)));
  });
  it("allows a far reservoir when gross profit per site day is high enough", () => {
    const d = decideAuthority(RULES, { product: "reservoir", total_incl_vat: 200000, one_way_km: 650, gp_per_site_day: 12000, flags: ["standard_size", "gp_at_target", "review_pass"] }, true);
    assert.equal(d.decision, "auto_send");
  });
});

describe("quote review", () => {
  const quote = {
    number: "QU9999", status: "DRAFT", expiry_date: "2026-12-15", branding_theme_id: "97c0efa0-72f2-46f2-9283-d505831d6231",
    subtotal: "1000.00", tax: "150.00", total: "1150.00",
    lines: [{ description: "PVC liner", quantity: 1, unit_amount: 800, line_amount: 800, tax_type: "OUTPUT3" }, { description: "Transport", quantity: 20, unit_amount: 10, line_amount: 200, tax_type: "OUTPUT3" }],
  };
  it("passes a consistent quote that matches the calculator", () => {
    const r = reviewQuote(quote, { totals: { total_excl_vat: "1000" }, xero_quote: { lines: [{ line_amount: "800" }, { line_amount: "200" }] } });
    assert.equal(r.verdict, "PASS");
  });
  it("flags a customer price mismatch and a wrong VAT type", () => {
    const r = reviewQuote({ ...quote, lines: [{ ...quote.lines[0], tax_type: "OUTPUT" }, quote.lines[1]] }, null, { incl: 1100 });
    assert.equal(r.verdict, "DISCREPANCY");
    assert.ok(r.findings.some((f) => f.check === "tax_type"));
    assert.ok(r.findings.some((f) => f.check === "request_total" && /HIGHER by R50.00/.test(f.message)));
  });
  it("flags a requested size the quote does not show", () => {
    const r = reviewQuote(quote, null, { request: "I need a 20 000 litre tank" });
    assert.ok(r.findings.some((f) => f.check === "request_size"));
  });
});

describe("pipeline core", () => {
  const calc = {
    status: "READY_FOR_OWNER_APPROVAL",
    input: { one_way_km: "120" },
    totals: { total_excl_vat: "100.00", vat: "15.00", total_incl_vat: "115.00" },
    profitability: { gross_profit: "4000.00", gross_profit_pct: "38.0" },
    crew: { site_establishment_days: "2" },
    xero_quote: { lines: [{ description: "Reservoir", quantity: "1", unit_amount: "100.00", line_amount: "100.00" }] },
    exceptions: [],
  };
  it("passes a clean standard reservoir to the auto-send rule, held by the kill switch", () => {
    const r = runPipelineCore({ engine: "reservoir", output: calc, request: { standard_size: true }, rules: RULES, autoSendEnabled: false, minimumGpPct: 20 });
    assert.equal(r.review.verdict, "PASS");
    assert.equal(r.summary.gp_per_site_day, 2000);
    assert.ok(r.facts.flags.includes("gp_at_target") && r.facts.flags.includes("review_pass"));
    assert.equal(r.authority.decision, "inbox");
    assert.equal(r.authority.rule_action, "auto_send");
  });
  it("sends a customer price mismatch to the owner", () => {
    const r = runPipelineCore({ engine: "reservoir", output: calc, request: { standard_size: true, customer_price_incl_vat: 110 }, rules: RULES, autoSendEnabled: true, minimumGpPct: 20 });
    assert.ok(r.facts.flags.includes("customer_price_mismatch"));
    assert.equal(r.authority.decision, "inbox");
    assert.ok(r.authority.reasons.some((x) => x.includes("different price")));
  });
  it("keeps a blocked calculator result in the inbox with the reason", () => {
    const blocked = { ...calc, status: "BLOCKED", exceptions: [{ code: "REFER_DISTANCE", severity: "block", message: "Too far." }] };
    const r = runPipelineCore({ engine: "reservoir", output: blocked, request: { standard_size: true }, rules: RULES, autoSendEnabled: true, minimumGpPct: 20 });
    assert.equal(r.authority.decision, "inbox");
    assert.ok(r.authority.reasons[0].includes("Too far."));
  });
});

describe("enquiry mapping", () => {
  it("maps a steel tank enquiry with a capacity to an installed reservoir without a roof", () => {
    const m = mapRfqToInput({ rfq_number: "RFQ-1", service_required: "Steel water tank", estimated_capacity_kl: 100, town: "Brits" }, { one_way_km: 60 });
    assert.equal(m.engine, "reservoir");
    assert.equal(m.capacity_kl, 100);
    assert.deepEqual(m.missing, []);
    assert.equal(m.input.installed, true);
    assert.equal(m.input.roof, false);
    assert.equal(m.input.one_way_km, 60);
  });
  it("lists what is missing instead of guessing", () => {
    const m = mapRfqToInput({ service_required: "HDPE dam liner", approximate_project_size_text: "about 1 200 m2" });
    assert.equal(m.engine, "hdpe");
    assert.equal(m.input.net_area_m2, 1200);
    assert.ok(m.missing.some((x) => x.startsWith("one-way")));
    assert.ok(m.missing.some((x) => x.startsWith("liner thickness")));
    const filled = mapRfqToInput({ service_required: "HDPE dam liner", approximate_project_size_text: "about 1 200 m2", material_preference: "1.5mm" }, { one_way_km: 80, installed: true });
    assert.deepEqual(filled.missing, []);
    assert.equal(filled.input.thickness_mm, 1.5);
  });
  it("sends services without a calculator to a person", () => {
    const m = mapRfqToInput({ service_required: "Dam leak repair" });
    assert.equal(m.engine, null);
    assert.equal(m.missing.length, 1);
  });
});
