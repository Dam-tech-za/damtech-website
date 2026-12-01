/**
 * Who sees which projects (DamTech Ops app brief, André 30 Nov 2026). The same
 * rules as the database function mobile_push_targets, so the phone, the widget
 * and the admin pages agree:
 *
 * - owner / admin: every project;
 * - sales / estimator: only projects where ops_projects.project_lead_id is them;
 * - viewer who is in a team (ops_team_members): only projects booked for that
 *   team, with no prices, payment figures or customer contact details;
 * - any other viewer: unchanged (every project, read only).
 *
 * Pure functions: no database access, so they can be unit-tested.
 */

import type { AdminRole } from "../auth/types";

export type ProjectScope =
  | { kind: "all" }
  | { kind: "lead"; userId: string }
  | { kind: "crew"; projectIds: ReadonlySet<string> };

export type TeamMembership = { team_id: string; valid_from: string | null; valid_until: string | null };

/** Teams a person is in today (dates are YYYY-MM-DD, South African day). */
export function activeTeamIds(rows: TeamMembership[], today: string): string[] {
  return [
    ...new Set(
      rows
        .filter((r) => (!r.valid_from || r.valid_from <= today) && (!r.valid_until || r.valid_until >= today))
        .map((r) => r.team_id),
    ),
  ];
}

export function projectScopeFor(
  role: AdminRole,
  userId: string,
  crew: { inTeam: boolean; projectIds: Iterable<string> },
): ProjectScope {
  if (role === "owner" || role === "admin") return { kind: "all" };
  if (role === "sales" || role === "estimator") return { kind: "lead", userId };
  if (role === "viewer" && crew.inTeam) return { kind: "crew", projectIds: new Set(crew.projectIds) };
  return { kind: "all" };
}

export function canSeeProject(scope: ProjectScope, project: { id: string; project_lead_id: string | null }): boolean {
  switch (scope.kind) {
    case "all":
      return true;
    case "lead":
      return project.project_lead_id === scope.userId;
    case "crew":
      return scope.projectIds.has(project.id);
  }
}

/** Money figures and customer contacts are hidden from crew. */
export const hidesMoney = (scope: ProjectScope) => scope.kind === "crew";

export function scopeProjects<T extends { id: string; project_lead_id: string | null }>(projects: T[], scope: ProjectScope): T[] {
  return scope.kind === "all" ? projects : projects.filter((p) => canSeeProject(scope, p));
}

type Redactable = {
  contact_person: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  quoted_total_incl_vat: number | null;
  quoted_total_excl_vat: number | null;
  amount_invoiced: number;
  amount_paid: number;
  amount_due: number;
  xero_quote_numbers: string[];
  xero_invoice_numbers: string[];
  payment_label_override?: string | null;
};

/**
 * Removes prices, payment figures and customer contacts from a project before
 * it leaves the server for a crew user. A `payment` picture, if present, is
 * replaced with an empty one (no label, no amounts).
 */
export function redactForCrew<T extends Redactable>(project: T): T {
  const out: T = {
    ...project,
    contact_person: null,
    contact_email: null,
    contact_phone: null,
    quoted_total_incl_vat: null,
    quoted_total_excl_vat: null,
    amount_invoiced: 0,
    amount_paid: 0,
    amount_due: 0,
    xero_quote_numbers: [],
    xero_invoice_numbers: [],
  };
  if ("payment_label_override" in out) out.payment_label_override = null;
  if ("payment" in out) {
    (out as Record<string, unknown>).payment = {
      label: null,
      overdue: false,
      invoiced: 0,
      paid: 0,
      due: 0,
      credited: 0,
      notYetInvoiced: null,
      remainingOnQuote: null,
      pctPaid: null,
      kinds: [],
    };
  }
  return out;
}

/**
 * No rand amounts on the phone. Same rule as mobile_push_targets:
 * drop "(R… paid, R… due)" groups, then any stray "R123 456.78".
 */
export function stripAmounts(text: string | null | undefined): string {
  return (text ?? "")
    .replace(/\s*\([^)]*R\s?[0-9][^)]*\)/g, "")
    .replace(/\s*R\s?[0-9][0-9 ,]*(\.[0-9]{2})?/g, "")
    .trim();
}

/** Activity kinds that never reach the phone (Xero housekeeping). */
export const WIDGET_HIDDEN_KINDS = ["xero_restore", "xero.review_applied"] as const;

/** Activity kinds that have a phone category (anything else is never shown). */
export const WIDGET_KINDS = [
  "stage.changed",
  "payment.status_changed",
  "project.created",
  "project.created_from_quote",
  "calendar",
  "invoice.linked",
  "invoice.linked_manually",
  "details.updated",
] as const;

/** Crew only hear about stage and schedule changes on their jobs (as for pushes). */
export const CREW_WIDGET_KINDS = ["stage.changed", "calendar"] as const;

/** Update types on the phone (same as the database function mobile_activity_category). */
export type ActivityCategory = "stage" | "payment" | "new_project" | "schedule" | "invoice" | "details";

/** Activity kind to phone category; null = never shown or pushed (Xero housekeeping, notes, anything new). */
export function activityCategory(kind: string): ActivityCategory | null {
  switch (kind) {
    case "stage.changed":
      return "stage";
    case "payment.status_changed":
      return "payment";
    case "project.created":
    case "project.created_from_quote":
      return "new_project";
    case "calendar":
      return "schedule";
    case "invoice.linked":
    case "invoice.linked_manually":
      return "invoice";
    case "details.updated":
      return "details";
    default:
      return null;
  }
}

export type FeedItem = {
  id: string;
  project_id: string;
  title: string;
  change: string;
  at: string;
  category: ActivityCategory;
  stage: string | null;
};

export type ActivityRow = { id: string; project_id: string; kind: string; summary: string | null; at: string };

/** Updates widget and Alerts: newest first, without amounts, at most `limit` (30 for the widget). */
export function widgetFeed(
  activity: ActivityRow[],
  projects: { id: string; title: string; project_lead_id: string | null; stage?: string | null }[],
  scope: ProjectScope,
  limit = 30,
): FeedItem[] {
  const byId = new Map(projects.map((p) => [p.id, p]));
  const out: FeedItem[] = [];
  for (const a of [...activity].sort((x, y) => (x.at < y.at ? 1 : x.at > y.at ? -1 : 0))) {
    const category = activityCategory(a.kind);
    if (!category) continue;
    if (scope.kind === "crew" && category !== "stage" && category !== "schedule") continue;
    const p = byId.get(a.project_id);
    if (!p || !canSeeProject(scope, p)) continue;
    out.push({
      id: a.id,
      project_id: a.project_id,
      title: p.title,
      change: stripAmounts(a.summary).slice(0, 140) || "Project updated",
      at: a.at,
      category,
      stage: p.stage ?? null,
    });
    if (out.length >= limit) break;
  }
  return out;
}

/** Stage colours, the same as the phone widgets. */
export const STAGE_COLOURS: Record<string, string> = {
  awaiting_deposit: "#F59E0B",
  planning: "#64748B",
  scheduled: "#026BC6",
  in_progress: "#7C3AED",
  handover: "#0D9488",
  completed: "#16A34A",
};

export const stageColour = (stage: string | null | undefined) => (stage && STAGE_COLOURS[stage]) || "#94A3B8";

/** The app's per-phone widget key: 64 lower-case hex characters. Only its SHA-256 is stored. */
export const WIDGET_KEY = /^[0-9a-f]{64}$/;
export const isWidgetKey = (key: unknown): key is string => typeof key === "string" && WIDGET_KEY.test(key);

/** Phone notification switches (Settings → Phone notifications). */
export const NOTIFICATION_PREFS = [
  { key: "stage", label: "Stage changed", defaultOn: true },
  { key: "payment", label: "Payment status changed", defaultOn: true },
  { key: "new_project", label: "New project", defaultOn: true },
  { key: "schedule", label: "Schedule / crew booking", defaultOn: false },
  { key: "invoice", label: "Invoice linked", defaultOn: false },
  { key: "details", label: "Details edited", defaultOn: false },
] as const;

export type NotificationPrefKey = (typeof NOTIFICATION_PREFS)[number]["key"];
export type NotificationPrefs = Record<NotificationPrefKey, boolean>;

export function defaultNotificationPrefs(): NotificationPrefs {
  return Object.fromEntries(NOTIFICATION_PREFS.map((p) => [p.key, p.defaultOn])) as NotificationPrefs;
}

/** Saved row (or nothing yet) to the six switches, filling defaults. */
export function prefsFromRow(row: Partial<Record<string, unknown>> | null | undefined): NotificationPrefs {
  const prefs = defaultNotificationPrefs();
  for (const p of NOTIFICATION_PREFS) {
    const v = row?.[p.key];
    if (typeof v === "boolean") prefs[p.key] = v;
  }
  return prefs;
}
