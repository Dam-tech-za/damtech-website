import { test } from "node:test";
import assert from "node:assert/strict";
import { DIAMETERS, flagLabel, shortCostLabel, unconfirmedAnchors, parseOverrides, priceDifference, quoteAsGridRow, FAR_SITE_DESCRIPTION, anchorValidUntil, flagList, gridIsStale, parseCalcInput, priceFromGrid, type GridRow } from "./reservoir-grid.ts";

// Made-up rates for the tests; the real ones live in pricing_rules.
const rules = { crew_travel_per_return_km: 10, far_site_km: 300, site_day_rate: 1000 };
const row = (over: Partial<GridRow> = {}): GridRow => ({
  diameter_m: 6, rows: 3, height_m: 2.286, installed: true, roof: false, capacity_kl: 64.6, site_days: 3, crew: 4,
  total_excl_vat: 30000, vat: 4500, total_incl_vat: 34500, gp_pct: 38, anchors_version: "a1", computed_at: "2026-12-03T10:00:00Z", flags: null,
  lines: [
    { description: "Reservoir kit 6 m x 3 rows", quantity: 1, unit_price: 27000, line_amount: 27000 },
    { description: "Site Establishment", quantity: 3, unit_price: 1000, line_amount: 3000 },
  ],
  ...over,
});

test("kit rows are shown exactly as stored, no transport", () => {
  const r = priceFromGrid(row({ installed: false }), { diameter_m: 6, rows: 3, installed: false, roof: false, one_way_km: 250 }, rules);
  assert.equal(r.lines.length, 2);
  assert.equal(r.total_excl_vat, 30000);
  assert.equal(r.vat, 4500);
  assert.equal(r.total_incl_vat, 34500);
  assert.equal(r.grid_total_mismatch, false);
});

test("installed near site adds a transport line only", () => {
  const r = priceFromGrid(row(), { diameter_m: 6, rows: 3, installed: true, roof: false, one_way_km: 120 }, rules);
  assert.deepEqual(r.lines.at(-1), { description: "Transport", quantity: 240, unit_price: 10, line_amount: 2400 });
  assert.equal(r.lines[1].unit_price, 1000);
  assert.equal(r.total_excl_vat, 32400);
  assert.equal(r.vat, 4860);
  assert.equal(r.total_incl_vat, 37260);
});

test("far site re-prices site establishment, rounded to R10", () => {
  const r = priceFromGrid(row(), { diameter_m: 6, rows: 3, installed: true, roof: false, one_way_km: 300 }, rules);
  const site = r.lines[1];
  // 1000 + 2 x 1000 / 3 = 1666.67 -> 1670
  assert.equal(site.unit_price, 1670);
  assert.equal(site.line_amount, 5010);
  assert.equal(site.description, FAR_SITE_DESCRIPTION);
  const r7 = priceFromGrid(row({ site_days: 7 }), { diameter_m: 6, rows: 3, installed: true, roof: false, one_way_km: 600 }, rules);
  // 1000 + 285.71 -> 1290
  assert.equal(r7.lines[1].unit_price, 1290);
});

test("stale banner, validity, flags and query parsing", () => {
  assert.equal(gridIsStale(["2026-12-03T11:00:00Z"], ["2026-12-03T10:00:00Z", "2026-12-03T12:00:00Z"]), true);
  assert.equal(gridIsStale(["2026-12-03T09:00:00Z"], ["2026-12-03T10:00:00Z"]), false);
  assert.equal(gridIsStale([], []), false);
  assert.equal(anchorValidUntil({ quote_date: "2026-11-20", valid_days: 7 }), "2026-11-27");
  assert.equal(anchorValidUntil({ quote_date: null, valid_days: 7 }), null);
  assert.deepEqual(flagList(["thin_margin"]), ["thin_margin"]);
  assert.deepEqual(flagList({ odd_size: true, note: "x", off: false }), ["odd_size", "note: x"]);
  assert.equal(DIAMETERS.length, 32);
  assert.equal(parseCalcInput({}), null);
  assert.deepEqual(parseCalcInput({ d: "6.5", rows: "4", type: "installed", roof: "yes", km: "120,5" }), { diameter_m: 6.5, rows: 4, installed: true, roof: true, one_way_km: 120.5 });
  assert.deepEqual(parseCalcInput({ d: "99", rows: "9", type: "kit", km: "-4" }), { diameter_m: 1.5, rows: 3, installed: false, roof: false, one_way_km: 0 });
});

test("placeholder and estimate costs raise the warning", () => {
  assert.deepEqual(unconfirmedAnchors([{ label: "Bolts", status: "placeholder" }, { label: "Sheet", status: "quoted" }, { label: "Liner", status: "estimate" }]), ["Bolts (placeholder)", "Liner (estimate)"]);
  assert.deepEqual(unconfirmedAnchors([{ label: "Sheet", status: "invoiced" }], "v3 bolts PLACEHOLDER"), ["Some supplier costs (see the cost version)"]);
  assert.deepEqual(unconfirmedAnchors([{ label: "Sheet", status: "quoted" }], "v3"), []);
});

test("what if: only changed, valid costs are overrides; difference in R and %", () => {
  const anchors = [{ key: "sheet", cost: 100 }, { key: "bolt", cost: 2 }, { key: "liner", cost: 50 }];
  assert.deepEqual(parseOverrides({ o_sheet: "120", o_bolt: "2.00", o_liner: "abc", o_unknown: "5", d: "6" }, anchors), { sheet: 120 });
  assert.deepEqual(parseOverrides({ o_sheet: "100" }, anchors), {});
  assert.deepEqual(priceDifference(1000, 1100), { rand: 100, pct: 10 });
  assert.deepEqual(priceDifference(0, 10), { rand: 10, pct: null });
  const base = row();
  const q = quoteAsGridRow({ total_excl_vat: 31000, vat: 4650, total_incl_vat: 35650, gp_pct: 33.4, lines: [{ description: "Site Establishment", quantity: 3, unit_price: 1000, line_amount: 3000 }], site_days: 3 }, base);
  assert.equal(q.total_excl_vat, 31000);
  assert.equal(q.lines.length, 1);
  assert.equal(q.installed, true);
});

test("flag codes and long cost labels read plainly", () => {
  assert.equal(flagLabel("EXPIRED_RATE"), "A supplier quote has expired");
  assert.equal(flagLabel("NEW_THING"), "New thing");
  assert.equal(flagLabel("odd: text"), "odd: text");
  assert.equal(shortCostLabel("Angle 40x40x2 (rim / top ring / roof chords), 6 m bar R106.74"), "Angle 40x40x2");
  assert.equal(shortCostLabel("Sealant, liner clips, top trim"), "Sealant, liner clips, top trim");
  assert.equal(shortCostLabel("PVC liner 550 gsm"), "PVC liner 550 gsm");
});

test("checks the calculator's named price columns against the Supabase schema snapshot", async () => {
  const { readFileSync } = await import("node:fs");
  const schema = JSON.parse(readFileSync("supabase/pricing-columns.json", "utf8"));
  const source = readFileSync("app/admin/pricing/reservoir-calculator/page.tsx", "utf8");
  for (const table of Object.keys(schema)) {
    const selections = [...source.matchAll(new RegExp('from\\("' + table + '"\\)\\.select\\("([^"]+)"', "g"))];
    const names = selections.flatMap(match => match[1].split(",")).map(name => name.trim()).filter(name => name !== "*");
    assert.ok(names.length, table);
    for (const name of names) assert.ok(Object.hasOwn(schema[table], name), table + "." + name);
  }
});
