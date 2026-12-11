import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  PROJECT_SCOPE_OPTIONS,
  PROJECT_SCOPE_REQUIRED_MESSAGE,
  checkProjectScope,
  normaliseProjectScope,
} from "./project-scope.ts";

describe("project scope", () => {
  it("offers exactly the three agreed labels", () => {
    assert.deepEqual([...PROJECT_SCOPE_OPTIONS], [
      "Supply only",
      "Supply and install",
      "Not sure",
    ]);
  });

  it("accepts each option and trims whitespace", () => {
    for (const option of PROJECT_SCOPE_OPTIONS) {
      assert.equal(normaliseProjectScope(` ${option} `), option);
    }
  });

  it("drops unknown or non-string values", () => {
    assert.equal(normaliseProjectScope("Install only"), "");
    assert.equal(normaliseProjectScope(""), "");
    assert.equal(normaliseProjectScope(null), "");
  });

  it("requires a scope on a normal quote", () => {
    assert.equal(
      checkProjectScope({ projectScope: "", isCatalogueRequest: false }),
      PROJECT_SCOPE_REQUIRED_MESSAGE,
    );
    assert.equal(
      checkProjectScope({ projectScope: "Supply and install", isCatalogueRequest: false }),
      null,
    );
  });

  it("does not require it for a catalogue kit invoice request", () => {
    assert.equal(checkProjectScope({ projectScope: "", isCatalogueRequest: true }), null);
  });
});
