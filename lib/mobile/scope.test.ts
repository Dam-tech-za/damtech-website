import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  activityCategory,
  isWidgetKey,
  STAGE_COLOURS,
  stageColour,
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

  it("admin: newest first, Xero kinds and amounts removed, with category and stage", () => {
    const feed = widgetFeed(activity, ALL.map((p) => ({ ...p, stage: p.id === "p2" ? "scheduled" : "planning" })), { kind: "all" });
    assert.deepEqual(feed.map((f) => f.id), ["a2", "a1", "a5", "a6"]);
    assert.equal(feed[0].change, "Deposit paid");
    assert.equal(feed[0].title, "Jones liner");
    assert.equal(feed[0].category, "payment");
    assert.equal(feed[0].stage, "scheduled");
    assert.equal(feed[2].category, "schedule");
    assert.equal(feed[3].change, "Value", "stray amount removed");
    assert.deepEqual(Object.keys(feed[0]).sort(), ["at", "category", "change", "id", "project_id", "stage", "title"]);
  });

  it("returns at most 30 by default (the widget's limit), fewer when asked", () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ ...activity[0], id: `m${i}`, at: new Date(Date.UTC(2026, 10, 1, 0, i)).toISOString() }));
    assert.equal(widgetFeed(many, ALL, { kind: "all" }).length, 30);
    assert.equal(widgetFeed(many, ALL, { kind: "all" }, 5).length, 5);
  });

  it("leaves out notes and unknown kinds (no phone category)", () => {
    const feed = widgetFeed([{ id: "n1", project_id: "p1", kind: "note", summary: "x", at: "2026-11-30T13:00:00Z" }, { id: "n2", project_id: "p1", kind: "something.new", summary: "y", at: "2026-11-30T13:00:00Z" }], ALL, { kind: "all" });
    assert.deepEqual(feed, []);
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

describe("phone categories (same as mobile_activity_category)", () => {
  it("maps every kind like the database function", () => {
    const cases: [string, string | null][] = [
      ["stage.changed", "stage"],
      ["payment.status_changed", "payment"],
      ["project.created", "new_project"],
      ["project.created_from_quote", "new_project"],
      ["calendar", "schedule"],
      ["invoice.linked", "invoice"],
      ["invoice.linked_manually", "invoice"],
      ["details.updated", "details"],
      ["xero_restore", null],
      ["xero.review_applied", null],
      ["note", null],
    ];
    for (const [kind, cat] of cases) assert.equal(activityCategory(kind), cat, kind);
  });
});

describe("stage colours (same as the widgets)", () => {
  it("uses the agreed colours", () => {
    assert.deepEqual(STAGE_COLOURS, {
      awaiting_deposit: "#F59E0B",
      planning: "#64748B",
      scheduled: "#026BC6",
      in_progress: "#7C3AED",
      handover: "#0D9488",
      completed: "#16A34A",
    });
    assert.equal(stageColour("unknown"), "#94A3B8");
    assert.equal(stageColour(null), "#94A3B8");
  });
});

describe("widget key", async () => {
  const { widgetKeyHash } = await import("./widget-key.ts");
  const key = "a".repeat(64);
  it("accepts only 64 lower-case hex characters", () => {
    assert.equal(isWidgetKey(key), true);
    assert.equal(isWidgetKey("A".repeat(64)), false);
    assert.equal(isWidgetKey("a".repeat(63)), false);
    assert.equal(isWidgetKey("g".repeat(64)), false);
    assert.equal(isWidgetKey(null), false);
  });
  it("stores SHA-256 lower-case hex, like encode(digest(key, 'sha256'), 'hex')", () => {
    // sha256 of 64 x "a", computed independently.
    assert.equal(widgetKeyHash(key), "ffe054fe7ae0cb6dc65c3af9b61d5209f439851db43d0ba5997337df154668eb");
    assert.match(widgetKeyHash(key), /^[0-9a-f]{64}$/);
    assert.throws(() => widgetKeyHash("not-a-key"));
  });
});

describe("app version codes", async () => {
  const { versionCodeFromName, isUpdateAvailable } = await import("./apk.ts");
  it("reads run x 100 + attempt from the build name", () => {
    assert.equal(versionCodeFromName("0.1.7.1"), 701);
    assert.equal(versionCodeFromName("0.1.6.1"), 601);
    assert.equal(versionCodeFromName("damtech-ops-0.1.12.2"), 1202);
    assert.equal(versionCodeFromName("0.1.4"), 401);
    assert.equal(versionCodeFromName("1.2.3"), null);
    assert.equal(versionCodeFromName("junk"), null);
  });
  it("offers an update only when the upload is newer than the phone", () => {
    const rel = { version: "0.1.7.1", version_code: 701 };
    assert.equal(isUpdateAvailable(rel, 601), true);
    assert.equal(isUpdateAvailable(rel, 701), false);
    assert.equal(isUpdateAvailable(rel, 801), false);
    assert.equal(isUpdateAvailable({ version: "0.1.7.1", version_code: null }, 601), true, "falls back to the name");
    assert.equal(isUpdateAvailable(null, 601), false);
    assert.equal(isUpdateAvailable(rel, 0), false);
  });
});

describe("phone screens", async () => {
  const { stageCounts, nextActionsDue, agendaDays, bookingsOn, contactLinks } = await import("./phone.ts");
  const P = (id: string, stage: string, due: string | null, extra: Record<string, unknown> = {}) => ({ id, title: id, stage, next_action: due ? "Do it" : null, next_action_due: due, ...extra });

  it("counts open projects per stage in board order", () => {
    const counts = stageCounts([P("a", "planning", null), P("b", "planning", null), P("c", "scheduled", null), P("d", "planning", null, { archived_at: "2026-11-01" })]);
    assert.deepEqual(counts.map((c) => [c.stage, c.count]), [["awaiting_deposit", 0], ["planning", 2], ["scheduled", 1], ["in_progress", 0], ["handover", 0], ["completed", 0]]);
  });

  it("lists next actions due: overdue first, then soonest, within 7 days", () => {
    const list = nextActionsDue([P("late2", "planning", "2026-11-29"), P("soon", "scheduled", "2026-12-03"), P("late1", "planning", "2026-11-20"), P("far", "planning", "2026-12-30"), P("done", "completed", "2026-11-01"), P("none", "planning", null)], "2026-12-01");
    assert.deepEqual(list.map((p) => [p.id, p.overdue]), [["late1", true], ["late2", true], ["soon", false]]);
  });

  it("puts multi-day bookings on every day they cover, in SA time, without cancelled ones", () => {
    const b = [
      { id: "x", start_at: "2026-12-01T05:00:00Z", end_at: "2026-12-03T14:00:00Z", status: "confirmed" },
      { id: "y", start_at: "2026-12-02T22:30:00Z", end_at: "2026-12-03T06:00:00Z", status: "tentative" }, // 00:30 SA on the 3rd
      { id: "z", start_at: "2026-12-01T06:00:00Z", end_at: "2026-12-01T10:00:00Z", status: "cancelled" },
      { id: "w", start_at: "2026-11-30T22:00:00Z", end_at: "2026-12-01T22:00:00Z", status: "confirmed" }, // all day 1 Dec SA
    ];
    const days = agendaDays(b, "2026-12-01", 4);
    assert.deepEqual(days.map((d) => [d.date, d.bookings.map((x) => x.id)]), [
      ["2026-12-01", ["w", "x"]],
      ["2026-12-02", ["x"]],
      ["2026-12-03", ["x", "y"]],
      ["2026-12-04", []],
    ]);
    assert.deepEqual(bookingsOn(b, "2026-12-02").map((x) => x.id), ["x"]);
    assert.equal(agendaDays([], "2026-12-01").length, 14);
  });

  it("makes call and WhatsApp links from SA numbers", () => {
    assert.deepEqual(contactLinks("082 123 4567"), { tel: "tel:+27821234567", whatsapp: "https://wa.me/27821234567" });
    assert.deepEqual(contactLinks("+27 (12) 332-1815"), { tel: "tel:+27123321815", whatsapp: "https://wa.me/27123321815" });
    assert.equal(contactLinks(""), null);
    assert.equal(contactLinks("abc"), null);
  });
});
