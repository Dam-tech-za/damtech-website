import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseDashboardRange } from "./types.ts";

describe("dashboard range parsing", () => {
  it("defaults to 30d", () => {
    assert.equal(parseDashboardRange(undefined), "30d");
    assert.equal(parseDashboardRange("nope"), "30d");
  });

  it("accepts known range ids", () => {
    assert.equal(parseDashboardRange("7d"), "7d");
    assert.equal(parseDashboardRange("month"), "month");
    assert.equal(parseDashboardRange(["ytd"]), "ytd");
  });
});

import { completeRows } from "./complete-rows.ts";

describe("complete dashboard figures", () => {
  for (const count of [0, 2001, 3001, 5001]) {
    it(`reads all ${count} rows despite a smaller server cap`, async () => {
      const data = Array.from({ length: count }, (_, i) => ({ id: String(i), amount: i + 1 }));
      const result = await completeRows((from, to) => Promise.resolve({
        count, data: data.slice(from, Math.min(to + 1, from + 137)), error: null,
      }));
      assert.deepEqual(result.data, data);
    });
  }
  it("rejects failed, truncated, duplicated and changed pages", async () => {
    const first = { count: 2, data: [{ id: "a" }], error: null };
    for (const next of [first, { ...first, data: [] }, { ...first, count: 3 }, { ...first, error: true }, { ...first, count: null }]) {
      await assert.rejects(completeRows(from => Promise.resolve(from ? next : first)));
    }
  });
});
