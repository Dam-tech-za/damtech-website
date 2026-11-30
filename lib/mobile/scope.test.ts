import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  activeTeamIds,
  canSeeProject,
  defaultNotificationPrefs,
  hidesMoney,
  prefsFromRow,
  projectScopeFor,
  redactForCrew,
  scopeProjects,
  stripAmounts,
  widgetFeed,
} from "./scope.ts";

const ME = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const P1 = { id: "p1", title: "Smith reservoir", project_lead_id: ME };
const P2 = { id: "p2", title: "Jones liner", project_lead_id: OTHER };
const P3 = { id: "p3", title: "Botha torch-on", project_lead_id: null };
const ALL = [P1, P2, P3];

describe("project scope", () => {
  it("owner and admin see every project", () => {
    for (const role of ["owner", "admin"] as const) {
      const s = projectScopeFor(role, ME, { inTeam: true, projectIds: [] });
      assert.equal(s.kind, "all");
      assert.deepEqual(scopeProjects(ALL, s), ALL);
      assert.equal(hidesMoney(s), false);
    }
  });

  it("sales and estimator see only projects they lead", () => {
    for (const role of ["sales", "estimator"] as const) {
      const s = projectScopeFor(role, ME, { inTeam: false, projectIds: [] });
      assert.deepEqual(scopeProjects(ALL, s).map((p) => p.id), ["p1"]);
      assert.equal(canSeeProject(s, P2), false);
      assert.equal(canSeeProject(s, P3), false, "no lead set is not theirs");
      assert.equal(hidesMoney(s), false);
    }
  });

  it("crew (viewer in a team) see only jobs booked for their team, without money", () => {
    const s = projectScopeFor("viewer", ME, { inTeam: true, projectIds: ["p2", "p3"] });
    assert.equal(s.kind, "crew");
    assert.deepEqual(scopeProjects(ALL, s).map((p) => p.id), ["p2", "p3"]);
    assert.equal(canSeeProject(s, P1), false);
    assert.equal(hidesMoney(s), true);
  });

  it("a crew member with no bookings sees nothing", () => {
    const s = projectScopeFor("viewer", ME, { inTeam: true, projectIds: [] });
    assert.deepEqual(scopeProjects(ALL, s), []);
  });

  it("a viewer who is not in a team is unchanged", () => {
    const s = projectScopeFor("viewer", ME, { inTeam: false, projectIds: [] });
    assert.equal(s.kind, "all");
  });

  it("team membership honours valid_from / valid_until", () => {
    const rows = [
      { team_id: "t1", valid_from: null, valid_until: null },
      { team_id: "t2", valid_from: "2026-12-01", valid_until: null },
      { team_id: "t3", valid_from: null, valid_until: "2026-11-29" },
      { team_id: "t1", valid_from: "2026-01-01", valid_until: "2026-12-31" },
    ];
    assert.deepEqual(activeTeamIds(rows, "2026-11-30"), ["t1"]);
  });
});

describe("crew redaction", () => {
  it("removes prices, payment figures and contacts", () => {
    const project = {
      id: "p1",
      title: "Smith reservoir",
      customer_name: "Smith Farms",
      contact_person: "Jan",
      contact_email: "jan@example.com",
      contact_phone: "082 000 0000",
      quoted_total_incl_vat: 123456.78,
      quoted_total_excl_vat: 107353.72,
      amount_invoiced: 98765.43,
      amount_paid: 50000,
      amount_due: 48765.43,
      xero_quote_numbers: ["QU-1234"],
      xero_invoice_numbers: ["INV-1"],
      payment_label_override: "deposit_paid",
      payment: { label: "deposit_paid", overdue: true, invoiced: 98765.43, paid: 50000, due: 48765.43, credited: 0, notYetInvoiced: 1, remainingOnQuote: 2, pctPaid: 40, kinds: [{ kind: "deposit" }] },
      stage: "scheduled",
    };
    const r = redactForCrew(project);
    assert.equal(r.title, "Smith reservoir");
    assert.equal(r.customer_name, "Smith Farms");
    assert.equal(r.stage, "scheduled");
    assert.equal(r.contact_person, null);
    assert.equal(r.contact_email, null);
    assert.equal(r.contact_phone, null);
    assert.equal(r.quoted_total_incl_vat, null);
    assert.equal(r.quoted_total_excl_vat, null);
    assert.equal(r.payment_label_override, null);
    assert.deepEqual(r.xero_quote_numbers, []);
    assert.deepEqual(r.xero_invoice_numbers, []);
    const json = JSON.stringify(r);
    for (const leak of ["123456", "98765", "50000", "48765", "jan@", "082 000", "QU-1234", "INV-1", "deposit"]) {
      assert.ok(!json.includes(leak), `leaked ${leak}`);
    }
    assert.equal(project.contact_person, "Jan", "the original is not changed");
  });
});

describe("amount stripping (same rule as mobile_push_targets)", () => {
  it("drops bracketed payment figures", () => {
    assert.equal(stripAmounts("Deposit paid (R12 500.00 paid, R3 000.00 due)"), "Deposit paid");
  });
  it("drops stray rand amounts", () => {
    assert.equal(stripAmounts("Invoice INV-0042 linked R 45,000.00"), "Invoice INV-0042 linked");
    assert.equal(stripAmounts("Value set to R123456"), "Value set to");
  });
  it("keeps text without amounts and handles empty", () => {
    assert.equal(stripAmounts("Stage: Scheduled → Installing"), "Stage: Scheduled → Installing");
    assert.equal(stripAmounts(null), "");
  });
  it("does not eat words that merely start with R", () => {
    assert.equal(stripAmounts("Roof sheets ordered"), "Roof sheets ordered");
  });
});

describe("widget feed", () => {
  const activity = [
    { id: "a1", project_id: "p1", kind: "stage.changed", summary: "Stage: Scheduled → Installing", at: "2026-11-30T08:00:00Z" },
    { id: "a2", project_id: "p2", kind: "payment.status_changed", summary: "Deposit paid (R10 000.00 paid, R0.00 due)", at: "2026-11-30T09:00:00Z" },
    { id: "a3", project_id: "p1", kind: "xero_restore", summary: "Restored", at: "2026-11-30T10:00:00Z" },
    { id: "a4", project_id: "p3", kind: "xero.review_applied", summary: "Applied", at: "2026-11-30T11:00:00Z" },
    { id: "a5", project_id: "p2", kind: "calendar", summary: "Booked for 2 Dec", at: "2026-11-30T07:00:00Z" },
    { id: "a6", project_id: "p3", kind: "details.updated", summary: "Value R5000", at: "2026-11-30T06:00:00Z" },
    { id: "a7", project_id: "gone", kind: "stage.changed", summary: "x", at: "2026-11-30T12:00:00Z" },
  ];

  it("admin: newest first, Xero kinds and amounts removed, at most five", () => {
    const feed = widgetFeed(activity, ALL, { kind: "all" });
    assert.deepEqual(feed.map((f) => f.id), ["a2", "a1", "a5", "a6"]);
    assert.equal(feed[0].change, "Deposit paid");
    assert.equal(feed[0].title, "Jones liner");
    assert.equal(feed[3].change, "Value", "stray amount removed");
    assert.deepEqual(Object.keys(feed[0]).sort(), ["at", "change", "id", "project_id", "title"]);
    const many = Array.from({ length: 9 }, (_, i) => ({ ...activity[0], id: `m${i}`, at: `2026-11-2${i}T00:00:00Z` }));
    assert.equal(widgetFeed(many, ALL, { kind: "all" }).length, 5);
  });

  it("lead: only their projects", () => {
    const feed = widgetFeed(activity, ALL, { kind: "lead", userId: ME });
    assert.deepEqual(feed.map((f) => f.id), ["a1"]);
  });

  it("crew: only stage and schedule on their jobs, never payments", () => {
    const feed = widgetFeed(activity, ALL, { kind: "crew", projectIds: new Set(["p2", "p3"]) });
    assert.deepEqual(feed.map((f) => f.id), ["a5"]);
  });
});

describe("notification switches", () => {
  it("defaults: stage, payment and new project on; the rest off", () => {
    assert.deepEqual(defaultNotificationPrefs(), { stage: true, payment: true, new_project: true, schedule: false, invoice: false, details: false });
  });
  it("saved values win, junk is ignored", () => {
    assert.deepEqual(prefsFromRow({ stage: false, schedule: true, invoice: "yes" }), { stage: false, payment: true, new_project: true, schedule: true, invoice: false, details: false });
    assert.deepEqual(prefsFromRow(null), defaultNotificationPrefs());
  });
});

describe("APK upload checks", async () => {
  const { checkApk, normaliseVersion, parseRelease, releasePath } = await import("./apk.ts");
  const enc = (s: string) => new TextEncoder().encode(s);
  const zip = (body: string) => {
    const b = new Uint8Array(4096);
    b.set([0x50, 0x4b, 0x03, 0x04]);
    b.set(enc(body), 100);
    return b;
  };
  it("accepts a signed APK", () => {
    assert.deepEqual(checkApk(zip("AndroidManifest.xml ... APK Sig Block 42")), { ok: true });
  });
  it("rejects a zip without a manifest, an unsigned APK and non-zips", () => {
    assert.equal(checkApk(zip("readme.txt")).ok, false);
    assert.equal(checkApk(zip("AndroidManifest.xml")).ok, false);
    assert.equal(checkApk(new Uint8Array(4096)).ok, false);
    assert.equal(checkApk(new Uint8Array(10)).ok, false);
  });
  it("reads the version from what people type or the artifact name", () => {
    assert.equal(normaliseVersion("0.1.4"), "0.1.4");
    assert.equal(normaliseVersion("damtech-ops-0.1.4.1"), "0.1.4.1");
    assert.equal(normaliseVersion("v1.2"), "1.2");
    assert.equal(normaliseVersion("latest"), null);
    assert.equal(normaliseVersion("../../x"), null);
  });
  it("builds safe storage paths and rejects bad release records", () => {
    assert.equal(releasePath("0.1.4", new Date("2026-11-30T12:34:56Z")), "releases/0.1.4-20261130123456.apk");
    assert.equal(parseRelease({ path: "../secret", version: "1", uploaded_at: "x" }), null);
    assert.equal(parseRelease(null), null);
    assert.equal(parseRelease({ path: "releases/a.apk", version: "0.1", uploaded_at: "2026-11-30" })?.size, 0);
  });
});
