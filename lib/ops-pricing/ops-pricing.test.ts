/**
 * Unit tests for the operations pricing engines with MADE-UP parameters (the real rates live in
 * Supabase and the private operations repository). Parity with the Python calculators is checked
 * separately by scripts/ops-pricing/parity.ts against a local checkout of that repository.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Dec, interpLog, solvePackagePrice, targetGp, ceilInt, roundUp, roundHalfUp, familyParams } from "./core.ts";
import { pricePvc, loadPvcParameters } from "./pvc.ts";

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
