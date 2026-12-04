import { test } from "node:test";
import assert from "node:assert/strict";
import { GUIDE_ROWS, PUBLISHED_LINER_PRICES, formatRange, guideFaqs } from "./dam-liner-guide.ts";

test("guide rows use the quoting method (135/163 and 496/601 m²)", () => {
  assert.deepEqual(GUIDE_ROWS.map((r) => [r.id, r.floor, r.surfaceM2, r.orderM2]), [
    ["10x10x2", "2 × 2 m", 135, 163],
    ["20x20x3", "8 × 8 m", 496, 601],
  ]);
});

test("the FAQs quote the table", () => {
  const [faq20, faq10] = guideFaqs();
  assert.match(faq20.answer, /496 m²/);
  assert.match(faq20.answer, /601 m²/);
  assert.match(faq10.answer, /135 m²/);
});

test("published prices are the owner-approved PVC figures only", () => {
  assert.ok(PUBLISHED_LINER_PRICES);
  assert.deepEqual(Object.keys(PUBLISHED_LINER_PRICES.perM2).sort(), ["pvc_550", "pvc_850"]);
  assert.deepEqual(PUBLISHED_LINER_PRICES.perM2.pvc_550, { supply: [125, 140], installed: [130, 160] });
  assert.equal(formatRange([1200, 1500]), "R 1 200 – R 1 500");
  // Worked examples sit inside the per-m² ranges on the dam surface.
  for (const r of GUIDE_ROWS) {
    const ex = PUBLISHED_LINER_PRICES.examples?.[r.id]?.pvc_550;
    assert.ok(ex?.supply && ex.installed);
    assert.ok(ex.supply / r.surfaceM2 >= 125 && ex.supply / r.surfaceM2 <= 141, `${r.id} supply`);
    assert.ok(ex.installed / r.surfaceM2 >= 130 && ex.installed / r.surfaceM2 <= 160, `${r.id} installed`);
  }
});
