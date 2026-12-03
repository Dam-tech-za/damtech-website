import { test } from "node:test";
import assert from "node:assert/strict";
import { GUIDE_ROWS, PUBLISHED_LINER_PRICES, formatRange, guideFaqs, guideRow } from "./dam-liner-guide.ts";
import { calculateDamLiningArea } from "./calculators-logic.ts";

test("guide rows match the public calculator for the same inputs", () => {
  const row = guideRow({ id: "x", topLength: 20, topWidth: 20, depth: 3 });
  const calc = calculateDamLiningArea({ topLength: "20", topWidth: "20", bottomLength: "8", bottomWidth: "8", depth: "3", sideSlope: "2", freeboard: "0.5", overlap: "0.3", anchorTrench: "1", wastage: "10" });
  assert.ok("values" in calc);
  const material = Number(String(calc.values["Estimated material area (incl. overlap & wastage)"]).replace(",", ".").replace(/[^\d.]/g, ""));
  assert.ok(Math.abs(material - row.materialM2) <= 5, `${material} vs ${row.materialM2}`);
  assert.equal(row.bottom, "8 × 8 m");
});

test("every guide row is sensible and the FAQs quote the table", () => {
  for (const r of GUIDE_ROWS) {
    assert.ok(r.materialM2 > r.linerAreaM2 && r.linerAreaM2 > 0 && r.volumeKl > 0, r.id);
  }
  const faq = guideFaqs()[0];
  const r20 = GUIDE_ROWS.find((r) => r.id === "20x20x3")!;
  assert.match(faq.answer, new RegExp(`${r20.linerAreaM2} m²`));
});

test("no prices are published until approved", () => {
  assert.equal(PUBLISHED_LINER_PRICES, null);
  assert.equal(formatRange([1200, 1500]), "R 1 200 – R 1 500");
});
