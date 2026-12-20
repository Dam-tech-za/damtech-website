import type { SupabaseClient } from "@supabase/supabase-js";
import type { AdminRole } from "@/lib/auth/types";
import { addDays, saToUtc } from "@/lib/operations/calendar";
import { loadProjectScope } from "./scope-store";
import { canSeeProject, type ProjectScope } from "./scope";

export type PhoneProjectRow = {
  id: string;
  title: string;
  stage: string;
  on_hold: boolean;
  next_action: string | null;
  next_action_due: string | null;
  site_town: string | null;
  project_lead_id: string | null;
  archived_at: string | null;
};

export type PhoneBooking = {
  id: string;
  project_id: string | null;
  title: string;
  kind: string;
  status: string;
  start_at: string;
  end_at: string;
  all_day: boolean;
  teams: string[];
  project: { title: string; site_town: string | null; stage: string } | null;
};

type BookingRow = Omit<PhoneBooking, "teams" | "project"> & { ops_booking_teams: { ops_teams: { name: string } | null }[] | null };

/** Open projects this person may see (Today chips and next actions). One query. Server only. */
export async function loadPhoneProjects(db: SupabaseClient, scope: ProjectScope): Promise<PhoneProjectRow[]> {
  const { data, error } = await db
    .from("ops_projects")
    .select("id, title, stage, on_hold, next_action, next_action_due, site_town, project_lead_id, archived_at")
    .is("archived_at", null)
    .limit(500);
  if (error) {
    console.error("[today] projects:", error.message);
    return [];
  }
  return ((data ?? []) as PhoneProjectRow[]).filter((p) => canSeeProject(scope, p));
}

/** Bookings from `from` for `days` days that this person may see. One query. Server only. */
export async function loadPhoneBookings(
  db: SupabaseClient,
  scope: ProjectScope,
  projects: PhoneProjectRow[],
  from: string,
  days: number,
): Promise<PhoneBooking[]> {
  const { data, error } = await db
    .from("ops_bookings")
    .select("id, project_id, title, kind, status, start_at, end_at, all_day, ops_booking_teams(ops_teams(name))")
    .neq("status", "cancelled")
    .lt("start_at", saToUtc(addDays(from, days), "00:00"))
    .gt("end_at", saToUtc(from, "00:00"))
    .order("start_at")
    .limit(200);
  if (error) {
    // Calendar not installed or unreadable: Today still shows the rest.
    console.error("[today] bookings:", error.message);
    return [];
  }
  const byId = new Map(projects.map((p) => [p.id, p]));
  return ((data ?? []) as unknown as BookingRow[])
    .filter((b) => (b.project_id ? byId.has(b.project_id) : scope.kind === "all"))
    .map(({ ops_booking_teams, ...b }) => {
      const p = b.project_id ? byId.get(b.project_id) : undefined;
      return {
        ...b,
        teams: (ops_booking_teams ?? []).map((t) => t.ops_teams?.name).filter((n): n is string => Boolean(n)),
        project: p ? { title: p.title, site_town: p.site_town, stage: p.stage } : null,
      };
    });
}

export async function loadPhoneScope(db: SupabaseClient, admin: { profile: { id: string; role: AdminRole } }) {
  return loadProjectScope(db, admin);
}
