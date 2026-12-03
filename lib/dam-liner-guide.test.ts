import { test } from "node:test";
import assert from "node:assert/strict";
import { GUIDE_ROWS, PUBLISHED_LINER_PRICES, formatRange, guideFaqs } from "./dam-liner-guide.ts";

test("guide rows use the quoting method (119/157 and 456/601 m²)", () => {
  assert.deepEqual(GUIDE_ROWS.map((r) => [r.id, r.floor, r.surfaceM2, r.orderM2]), [
    ["10x10x2", "2 × 2 m", 119, 157],
    ["20x20x3", "8 × 8 m", 456, 601],
  ]);
});

test("the FAQs quote the table", () => {
  const [faq20, faq10] = guideFaqs();
  assert.match(faq20.answer, /456 m²/);
  assert.match(faq20.answer, /601 m²/);
  assert.match(faq10.answer, /119 m²/);
});

test("no prices are published until approved", () => {
  assert.equal(PUBLISHED_LINER_PRICES, null);
  assert.equal(formatRange([1200, 1500]), "R 1 200 – R 1 500");
});
