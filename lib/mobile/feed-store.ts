import type { SupabaseClient } from "@supabase/supabase-js";
import type { AdminRole } from "@/lib/auth/types";
import { loadProjectScope } from "./scope-store";
import { CREW_WIDGET_KINDS, WIDGET_KINDS, widgetFeed, type ActivityRow, type FeedItem } from "./scope";

/** The updates feed for one person (widget, Alerts, Today). Server only. */
export async function loadFeedFor(db: SupabaseClient, admin: { profile: { id: string; role: AdminRole } }, limit: number): Promise<FeedItem[]> {
  const scope = await loadProjectScope(db, admin);
  let query = db
    .from("ops_project_activity")
    .select("id, project_id, kind, summary, at")
    .in("kind", scope.kind === "crew" ? [...CREW_WIDGET_KINDS] : [...WIDGET_KINDS])
    .order("at", { ascending: false })
    .limit(scope.kind === "all" ? limit : 300);
  if (scope.kind === "crew") {
    if (!scope.projectIds.size) return [];
    query = query.in("project_id", [...scope.projectIds]);
  }
  const { data: activity, error } = await query;
  if (error || !activity?.length) return [];
  const ids = [...new Set(activity.map((a) => a.project_id as string))];
  const { data: projects } = await db.from("ops_projects").select("id, title, project_lead_id, stage").in("id", ids);
  return widgetFeed(activity as ActivityRow[], (projects ?? []) as { id: string; title: string; project_lead_id: string | null; stage: string }[], scope, limit);
}
