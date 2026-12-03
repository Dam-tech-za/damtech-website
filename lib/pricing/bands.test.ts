import { test } from "node:test";
import assert from "node:assert/strict";
import { changedFields, groupBands, labelFor, parseBandForm, parseRuleValue, sizeRange, type PricingBand } from "./bands.ts";

const band = (over: Partial<PricingBand>): PricingBand => ({
  id: "1", product: "pvc", scope: "supply", unit: "m2", size_min: 0, size_max: 100, list_price: 10, floor_price: 8, site_days: null,
  thin_margin: false, flags: null, active: true, version: "rev4", approved_by: null, approved_at: null, updated_at: "", ...over,
});

const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};

test("bands group by product then scope, sorted by size, with no product list in the code", () => {
  const groups = groupBands([
    band({ id: "a", product: "reservoir", scope: "installed", size_min: 50 }),
    band({ id: "b", product: "reservoir", scope: "installed", size_min: 10 }),
    band({ id: "c", product: "new_product", scope: "supply", size_min: 0 }),
    band({ id: "d", product: "reservoir", scope: "supply", size_min: 0 }),
  ]);
  assert.deepEqual(groups.map((g) => [g.product, g.scopes.map((s) => [s.scope, s.bands.map((b) => b.id)])]), [
    ["new_product", [["supply", ["c"]]]],
    ["reservoir", [["installed", ["b", "a"]], ["supply", ["d"]]]],
  ]);
});

test("labels and size ranges", () => {
  assert.equal(labelFor("torch_on"), "Torch on");
  assert.equal(labelFor("hdpe"), "HDPE");
  assert.equal(sizeRange({ size_min: 500, size_max: null, unit: "m2" }), "500+ m²");
  assert.equal(sizeRange({ size_min: 10, size_max: 50, unit: "kL" }), "10–50 kL");
});

test("band form: numbers, optional site days, checkboxes, floor not above list", () => {
  assert.deepEqual(parseBandForm(form({ list_price: "1 250,50", floor_price: "1000", site_days: "", thin_margin: "on", flags: " far " })), {
    list_price: 1250.5, floor_price: 1000, site_days: null, thin_margin: true, flags: "far", active: false,
  });
  assert.throws(() => parseBandForm(form({ list_price: "100", floor_price: "120" })), /floor price cannot be above/);
  assert.throws(() => parseBandForm(form({ list_price: "-1", floor_price: "0" })), /0 or more/);
  assert.throws(() => parseBandForm(form({ list_price: "", floor_price: "0" })), /required/);
});

test("rule values and change detection", () => {
  assert.equal(parseRuleValue("12,5"), 12.5);
  assert.throws(() => parseRuleValue("abc"), /number/);
  assert.deepEqual(changedFields({ list_price: "100.00", flags: null, active: true }, { list_price: 100, flags: "x", active: true }), { flags: [null, "x"] });
});
