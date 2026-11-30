import type { SupabaseClient } from "@supabase/supabase-js";
import type { AdminRole } from "@/lib/auth/types";
import { todayInSouthAfrica } from "@/lib/operations/lifecycle";
import { activeTeamIds, canSeeProject, hidesMoney, projectScopeFor, type ProjectScope, type TeamMembership } from "./scope";

/**
 * Server side of lib/mobile/scope.ts: reads the person's team memberships and
 * their team's bookings. Server code only (uses the service-role client).
 */
export async function loadProjectScope(db: SupabaseClient, admin: { profile: { id: string; role: AdminRole } }): Promise<ProjectScope> {
  const { id, role } = admin.profile;
  if (role !== "viewer") return projectScopeFor(role, id, { inTeam: false, projectIds: [] });

  const members = await db.from("ops_team_members").select("team_id, valid_from, valid_until").eq("user_id", id);
  if (members.error) {
    // Calendar tables missing: nobody can be in a team yet, so nothing changes.
    console.error("[scope] team members:", members.error.message);
    return projectScopeFor(role, id, { inTeam: false, projectIds: [] });
  }
  const teams = activeTeamIds((members.data ?? []) as TeamMembership[], todayInSouthAfrica());
  if (!teams.length) return projectScopeFor(role, id, { inTeam: false, projectIds: [] });

  const booked = await db.from("ops_booking_teams").select("ops_bookings(project_id, status)").in("team_id", teams);
  if (booked.error) {
    // Fail closed: a crew member sees no projects rather than every project.
    console.error("[scope] team bookings:", booked.error.message);
    return projectScopeFor(role, id, { inTeam: true, projectIds: [] });
  }
  type Row = { ops_bookings: { project_id: string | null; status: string } | { project_id: string | null; status: string }[] | null };
  const projectIds = ((booked.data ?? []) as unknown as Row[])
    .flatMap((r) => (Array.isArray(r.ops_bookings) ? r.ops_bookings : r.ops_bookings ? [r.ops_bookings] : []))
    .filter((b) => b.project_id && b.status !== "cancelled")
    .map((b) => b.project_id as string);
  return projectScopeFor(role, id, { inTeam: true, projectIds });
}

/**
 * Guard for server actions that read one project's details. Returns an error
 * message when the person may not see the project (or its money), else null.
 */
export async function projectReadBlocked(
  db: SupabaseClient,
  admin: { profile: { id: string; role: AdminRole } },
  projectId: string,
  opts: { money?: boolean } = {},
): Promise<string | null> {
  const scope = await loadProjectScope(db, admin);
  if (scope.kind === "all") return null;
  if (opts.money && hidesMoney(scope)) return "Prices are not shown for your role.";
  const { data } = await db.from("ops_projects").select("id, project_lead_id").eq("id", projectId).maybeSingle();
  if (!data || !canSeeProject(scope, data as { id: string; project_lead_id: string | null })) return "That project could not be found.";
  return null;
}
