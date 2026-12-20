import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

function source(path: string) {
  return readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");
}

test("CRM menus and customer records link to Xero details and omit local quote creation", () => {
  const page = source("app/admin/rfqs/[id]/page.tsx");
  assert.match(page, /id="rfq-xero-quote"/);
  assert.match(page, /action=\{allocateXeroQuoteAction\}/);
  for (const screen of [
    page,
    source("components/admin/rfqs/RfqActionMenu.tsx"),
    source("components/admin/rfqs/RfqDetailActions.tsx"),
    source("app/admin/customers/[id]/page.tsx"),
  ]) {
    assert.match(screen, /#rfq-xero-quote/);
    assert.doesNotMatch(screen, /\/admin\/quotes\/|rfq-prepare-quote|\.from\("quotes"\)/);
  }
});

test("enquiry actions no longer expose any local draft conversion endpoint", () => {
  const actions = source("app/admin/rfqs/actions.ts");
  assert.doesNotMatch(actions, /convertRfqToQuote|convertRfqAction|prepareQuoteSuggestionsAction/);
  assert.match(actions, /export async function allocateXeroQuoteAction/);
  assert.match(actions, /export async function clearXeroQuoteAllocationAction/);
});
