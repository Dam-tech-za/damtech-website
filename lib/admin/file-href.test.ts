import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isFileHref } from "./file-href.ts";

describe("isFileHref", () => {
  it("treats template and guide downloads as files", () => {
    for (const href of [
      "/admin/pricing/import/templates/damtech-inventory-import-template.csv",
      "/admin/pricing/tank-models/import/templates/damtech-tank-models-template.csv/",
      "/admin/pricing/import/templates/damtech-inventory-import-guide.md",
      "/exports/report.PDF?x=1",
    ]) {
      assert.equal(isFileHref(href), true, href);
    }
  });

  it("leaves admin pages as client-side links", () => {
    for (const href of [
      "/admin/pricing/",
      "/admin/pricing/import/",
      "/admin/pricing/tank-models/import/history/",
      "/admin/rfqs/?status=new",
      "/admin/settings/pdf/",
    ]) {
      assert.equal(isFileHref(href), false, href);
    }
  });
});
