import type { SupabaseClient } from "@supabase/supabase-js";
import { cache } from "react";
import { getCurrentAdmin } from "@/lib/auth/get-current-user";
import { loadProjectScope } from "@/lib/mobile/scope-store";
import { scopeProjects } from "@/lib/mobile/scope";
import { canAccessNavItem } from "@/lib/auth/permissions";
import type { AdminRole } from "@/lib/auth/types";
import { attentionBuckets, orderNeedsAction } from "@/lib/operations/board";
import { todayInSouthAfrica } from "@/lib/operations/lifecycle";
import type { OpsProject } from "@/lib/operations/types";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import type { AttentionCounts } from "./attention";

/** Shared work counts. Financial reports load separately on the dashboard only. */
export type OverviewOps = {
  attention: Pick<AttentionCounts, "assignedDue" | "opsOverdueActions" | "opsNoNextAction" | "opsSupplierOrders" | "unmatchedXero">;
  activeProjects: number | null;
  needsReview: number | null;
};

type AttentionProject = Pick<OpsProject, "project_lead_id" | "id" | "title" | "on_hold_reason" | "stage" | "on_hold" | "next_action" | "next_action_due" | "needs_review" | "archived_at">;

export const getOverviewOps = cache(async function getOverviewOps(role: AdminRole): Promise<OverviewOps> {
  const result: OverviewOps = { attention: {}, activeProjects: null, needsReview: null };
  if (!canAccessNavItem(role, "operations")) return result;

  const admin = await getCurrentAdmin();
  if (!admin || admin.profile.role !== role) return result;
  const canReview = canAccessNavItem(role, "xero-review");

  let db: SupabaseClient;
  try {
    db = createServiceRoleClient();
  } catch {
    return { ...result, attention: { opsOverdueActions: null, opsNoNextAction: null, opsSupplierOrders: null, unmatchedXero: canReview ? null : undefined } };
  }
  const today = todayInSouthAfrica();
  const [projects, orders, unmatched, scope] = await Promise.all([
    db.from("ops_projects").select("id, project_lead_id, title, on_hold_reason, stage, on_hold, next_action, next_action_due, needs_review, archived_at").neq("stage", "completed").is("archived_at", null),
    db.from("ops_material_orders").select("project_id, status, expected_date").not("status", "in", "(collected_delivered,cancelled)"),
    canReview ? db.from("ops_xero_unmatched").select("id", { count: "exact", head: true }).eq("status", "open") : null,
    loadProjectScope(db, admin),
  ]);

  const rows = scopeProjects((projects.data ?? []) as AttentionProject[], scope);
  if (projects.error) {
    result.attention.opsOverdueActions = null;
    result.attention.opsNoNextAction = null;
  } else {
    result.attention.assignedDue = rows.filter(p =>
      p.project_lead_id === admin.profile.id && !p.on_hold && p.next_action &&
      p.next_action_due && p.next_action_due <= today
    ).length;
    const buckets = attentionBuckets(rows, today);
    result.attention.opsOverdueActions = buckets.find((b) => b.bucket === "overdue")?.projects.length ?? 0;
    result.attention.opsNoNextAction = buckets.find((b) => b.bucket === "no_next_action")?.projects.length ?? 0;
    result.activeProjects = rows.length;
    result.needsReview = rows.filter(row => row.needs_review).length;
  }
  const visibleIds = new Set(rows.map(p => p.id));
  result.attention.opsSupplierOrders = orders.error || (projects.error && scope.kind !== "all")
    ? null
    : (orders.data ?? []).filter(o =>
        (scope.kind === "all" || visibleIds.has(o.project_id)) && orderNeedsAction(o as never, today)
      ).length;
  if (unmatched) result.attention.unmatchedXero = unmatched.error ? null : (unmatched.count ?? 0);

  return result;
});
