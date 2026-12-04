import { test } from "node:test";
import assert from "node:assert/strict";
import { LinerAreaError, linerArea } from "./dam-liner-area.ts";

// Check figures from the operations PVC calculator (r8: 1 m anchor trench on earth dams).
test("earth dams match the quoting calculator", () => {
  const a = linerArea({ shape: "earth", topLength: 10, topWidth: 10, depth: 2, sideSlope: 2 });
  assert.equal(Math.round(a.surfaceArea), 135);
  assert.equal(Math.round(a.orderArea), 163);
  const b = linerArea({ shape: "earth", topLength: 20, topWidth: 20, depth: 3, sideSlope: 2 });
  assert.equal(Math.round(b.surfaceArea), 496);
  assert.equal(Math.round(b.orderArea), 601);
  const c = linerArea({ shape: "earth", topLength: 20, topWidth: 20, depth: 2, sideSlope: 1 });
  assert.ok(Math.abs(c.surfaceArea - 531.65) < 0.01, String(c.surfaceArea));
});

test("round and rectangular dams, and a floor that is too small", () => {
  const r = linerArea({ shape: "round", diameter: 10, height: 2 });
  assert.ok(Math.abs(r.surfaceArea - (Math.PI * 25 + Math.PI * 10 * 2.3)) < 1e-6);
  const q = linerArea({ shape: "rectangular", length: 10, width: 5, height: 1.5 });
  assert.ok(Math.abs(q.surfaceArea - (50 + 30 * 1.8)) < 1e-6);
  assert.throws(() => linerArea({ shape: "earth", topLength: 8, topWidth: 8, depth: 2, sideSlope: 2 }), LinerAreaError);
});
