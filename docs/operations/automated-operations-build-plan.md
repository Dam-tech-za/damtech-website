# Automated operations: build plan (planning only, not started)

Brief: `Dam-tech-za/damtech-ai-operations` → `docs/specs/SYSTEM-automated-operations-v1.md` (branch `claude/eloquent-bell-7uriq6`, commit 4dde183), approved by André 1 Dec 2026.
Owner addition (1 Dec 2026): the system must also keep the **admin panel statuses current**: quote status (sent, viewed, accepted, declined, expired), RFQ status, and the **material requests and orders sent to suppliers**.
Status: plan for André's approval. No code, tables or settings have been changed.

## 1. What already exists in the admin panel

| Brief item | Already built | Gap |
|---|---|---|
| Intake (2.4.1) | Website RFQ form → `rfqs`, notifications, info-request emails, dedupe helpers, RFQ statuses incl. `quote_sent` | WhatsApp manual-entry form, geocode + km per base on intake, 14-day dedupe rule |
| Quotes | `quotes` + `quote_line_items`, statuses `draft → internal_review → approved → sent → viewed → accepted/rejected/expired/superseded`, revisions, events, audit, PDF, reminder and expiry crons | Pipeline state, calculator input/output stored on the quote, review result, authority decision |
| Xero link | Bridge client (read tools), `ops_xero_quote_links`, Xero sync cron (accepted/invoiced quotes, invoices, payment status per project), unmatched queue | Bridge **write** calls from the website (`create_quote`, `send_quote`, `send_invoice`); status sync for SENT / DECLINED / EXPIRED |
| Pricing | `lib/estimating`, `lib/pricing` (catalogue, supplier price versions, stale-price check), Reservoir BOQ (`reservoir_designs` r17), PVC liner courier quotes | The five Python calculators are **not** ported; no versioned parameter table |
| Distance | `travel_origins`, `lib/operations/distance.ts`, SA places list | Routing-based km per base on intake |
| Orders | `ops_projects`, `ops_material_orders` (statuses `not_ordered → quote_requested → quoted → approved → ordered → … → collected_delivered`), order lines, receipts, supplier bills from Xero, procurement page | **No supplier emails are sent from the system yet**; statuses are set by hand |
| Calendar / site | `ops_bookings`, checklists, site inspections | Daily site record, standing-time log |
| Phone | Android app, push via `mobile_devices` + `notification_outbox` | Approval inbox screen and re-notify rule |
| Money | Accounting dashboard, `ops_financial_snapshots` | Weekly ops dashboard |
| Audit | `audit_log` on admin actions | Rule that allowed each automated action |

## 2. New tables (all with RLS on and explicit grants, per the repo rule)
- `pricing_parameter_versions` (product, version, json, approved_by, approved_at, active)
- `ops_rules` (key, value, version, changed_by, changed_at, note)
- `ops_authority_rules` (ordered, first match wins) + `ops_settings.auto_send_enabled` (kill switch, default **off**)
- `ops_quote_runs` (one per pipeline run: stage, calculator input/output, review findings, authority decision and rule, timestamps)
- `ops_approvals` (inbox items, decision, edits, override → "make this the default?")
- `ops_shadow_decisions` (P2: system decision vs André's, for the 90% agreement test)
- `ops_supplier_messages` (each RFQ / purchase order email to a supplier: order, recipients, HTML snapshot, Resend id, sent/replied)

## 3. Status updates (owner addition)
| Event | Admin panel update |
|---|---|
| Pipeline stage changes | Quote run stage shown on the RFQ and the quote |
| Quote sent (auto or approved) via bridge `send_quote` | Quote `sent`, RFQ `quote_sent`, event + audit, Xero link stored |
| Customer opens the public quote link | Quote `viewed` (exists) |
| Xero status changes (sync every run) | `ACCEPTED` → `accepted` + project; `DECLINED` → `rejected`; expiry date passed → `expired`; `INVOICED` → project invoiced |
| Day 3 / day 10 follow-up sent | Event on the quote; shown in the timeline |
| Supplier RFQ emailed | Material order `quote_requested`, message logged |
| Supplier quote entered / approved | `quoted` / `approved` |
| Purchase order emailed (after deposit verified in Xero) | `ordered`, expected date set |
| Receipt captured | `partially_received` / `collected_delivered` (exists) |
| Supplier bill appears in Xero | Bill linked to the order (exists) |
| Order late against expected date | Shown in the daily digest and on the project |

## 4. Phases (from the brief) and the order of work
**P1. Engine, rules, inbox (auto-send off)**
1. Port `pvc_pricing`, `ringbeam_pricing`, `torch_on_pricing`, `hdpe_pricing` + `hdpe_stock`, then `reservoir_pricing` + `wall_design` + `roof_structure` (about 3,700 lines of Python) to `lib/ops-pricing/`, parameters from `pricing_parameter_versions` (seeded from r15, r7, draft8, r8, ringbeam r1).
2. Parity harness: the TS engine must match Python **to the cent** on (a) the 100 exported quote pairs QU0424–QU0523, (b) the existing Python tests, and (c) several thousand generated inputs per product run through the Python calculators (differential test, catches edge cases the 100 quotes miss). Parity report committed.
3. `ops_rules` + `ops_authority_rules` seeded from the brief; admin settings screens to edit them.
4. Pipeline to review: enrich (km per base, nearest size, dedupe) → price → review (port of `quote_review.py`) → authority decision (always "inbox" while the switch is off).
5. Approval inbox (phone first) with the "why", review findings, PDF preview, Approve & send / Edit / Reject.
Acceptance: replay of QU0424–QU0523 matches the sent totals or the difference is a recorded owner override.

**P2. Sending and follow-up.** Bridge write path from the website, Approve & send through `send_quote` (EN/AF, CC, bank letter), status sync in section 3, day 3/10 follow-ups, terms sets per product (bridge side), 07:00 digest, two weeks shadow mode.

**P3. Order to delivery.** Acceptance → project, deposit check against the Xero bank feed, supplier RFQ/PO emails (bordered HTML tables, job reference only) with automatic order statuses, receipts, standing-time log, balance invoice via `send_invoice`; monthly supplier price refresh with `valid_until`.

**P4.** Weekly dashboard, WhatsApp intake.

Each phase ships as its own PR(s) with tests; nothing deploys without André's "push to main".

## 5. Needed from the operations session
1. The 100 input/result pairs QU0424–QU0523 (the `data/` folder is git-ignored), plus the sent Xero totals for each.
2. Bridge: which tools the website may call for writes (`create_quote`, `update_draft_quote`, `send_quote`, `send_invoice`, `get_bank_transactions`), the key/scope for that, and confirmation that `send_quote` marks the quote SENT before emailing.
3. Bridge: a status read for many quotes at once (all statuses incl. SENT/DECLINED), or confirmation `get_quotes` covers it.
4. Whether supplier emails go through the bridge's Resend path or the website's own Resend sender (the website already sends through Resend).
5. The terms sets per product (2.8) once drafted.

### Answers from the operations session (1 Dec 2026)
- Test vectors: operations repo branch `test-vectors-2026-12-01`, `docs/test-vectors/`: 90 anonymised calculator cases (reservoir 47, HDPE 20, PVC 20, torch-on 2, ring beam 1), each naming its parameter version, plus Xero totals for QU0424–QU0523. Calculator parity and sent-quote agreement are tested separately, because many sent totals include owner overrides. All historic parameter versions are kept so old cases replay. Current calculators and parameters are on `claude/eloquent-bell-7uriq6` (main is behind).
- Bridge: the website key today allows read tools and `create_contact_from_website` only. Write access (`create_quote`, `update_draft_quote`, `send_quote`, `send_invoice`) is André's security decision. Proposed: a per-tool allowlist for the website key, every website write tagged with an `ops_approvals` id and logged in the bridge audit log, and `send_*` refused unless the total matches the approved total. `send_quote` marks SENT before emailing (reverts to DRAFT if marking fails).
- Status read: `get_quotes` filters DRAFT / SENT / ACCEPTED / DECLINED / INVOICED (100 per page). "Expired" is derived from the expiry date; "viewed" stays the website's own public-link tracking.
- Supplier emails: the website's own Resend sender, bordered inline-styled table, job reference only, CC info@, copy saved to the project record.
- Terms sets per product: drafted by the operations session with the bridge change.

## 6. Decisions for André
1. Approve P1 as the first build.
2. Who besides André may approve inbox items, and up to what value.
3. Website write access to the Xero bridge (allowlisted tools, approval id and total check on every send), needed from P2.
4. Whether the old website calculators should switch to the new engine in P1 or after parity is proven.
