import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSeasonalConfirmation, currentSeason } from "./seasonal.ts";

const at = (iso: string) => new Date(iso);
const input = {
  customerName: "Johan van Wyk",
  rfqNumber: "RFQ-2026-00999",
  serviceRequired: "Steel water tank",
  projectLocation: "Bela-Bela",
  replyTo: "info@dam-tech.co.za",
  phone: "+27 82 853 1026",
  whatsAppUrl: "https://wa.me/27673587425",
  siteUrl: "https://www.dam-tech.co.za",
};

test("season follows the South African calendar date", () => {
  assert.equal(currentSeason(at("2026-11-30T12:00:00+02:00")), null);
  assert.equal(currentSeason(at("2026-12-18T09:00:00+02:00")), "festive");
  assert.equal(currentSeason(at("2026-12-31T23:30:00+02:00")), "festive");
  // 31 Dec 22:30 UTC is already 1 Jan in South Africa.
  assert.equal(currentSeason(at("2026-12-31T22:30:00Z")), "newyear");
  assert.equal(currentSeason(at("2027-01-31T23:00:00+02:00")), "newyear");
  assert.equal(currentSeason(at("2027-02-01T00:30:00+02:00")), null);
});

test("festive reply names the closure and reopening dates", () => {
  const r = buildSeasonalConfirmation("festive", input, at("2026-12-18T09:00:00+02:00"));
  assert.match(r.subject, /RFQ-2026-00999/);
  assert.match(r.html, /Season's greetings/);
  assert.match(r.text, /Monday 4 January 2027/);
  assert.match(r.text, /^Hello Johan,/);
});

test("New Year reply drops the closure wording from 4 January", () => {
  const before = buildSeasonalConfirmation("newyear", input, at("2027-01-02T09:00:00+02:00"));
  const after = buildSeasonalConfirmation("newyear", input, at("2027-01-05T09:00:00+02:00"));
  assert.match(before.text, /back in the office on Monday 4 January 2027/);
  assert.doesNotMatch(after.text, /4 January/);
  assert.match(after.html, /Happy New Year 2027/);
});

test("customer text is escaped and blank fields are left out", () => {
  const r = buildSeasonalConfirmation(
    "festive",
    { ...input, customerName: "<b>Eve</b>", serviceRequired: "", projectLocation: "" },
    at("2026-12-18T09:00:00+02:00"),
  );
  assert.doesNotMatch(r.html, /<b>Eve<\/b>/);
  assert.doesNotMatch(r.html, /Service:/);
  assert.doesNotMatch(r.html, /Site:/);
});
