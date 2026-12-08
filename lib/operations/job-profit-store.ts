import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildJobProfit, toCents, type JobRates, type JobProfitRow } from "./job-profit";

/**
 * Loads the job-profit inputs (read-only). Rates come from company_settings
 * (job_labour_rate_per_crew_day, job_overhead_rate_per_site_day) once that
 * migration is applied and the values are set; until then rates are null and only GP is shown.
 */
export async function loadJobProfit(db: SupabaseClient): Promise<{ rows: JobProfitRow[]; rates: JobRates | null; error: string | null }> {
  const [projects, orders, settings] = await Promise.all([
    db.from("ops_projects").select("id, title, customer_name, xero_quote_numbers, stage, completed_at").is("archived_at", null).limit(2000),
    db.from("ops_material_orders").select("project_id, cost_excl_vat, status").not("project_id", "is", null).limit(5000),
    db.from("company_settings").select("*").limit(1).maybeSingle(),
  ]);
  if (projects.error || orders.error) {
    return { rows: [], rates: null, error: (projects.error ?? orders.error)!.message };
  }
  const ids = [...new Set((orders.data ?? []).map((o) => o.project_id as string))];
  const completedIds = (projects.data ?? []).filter((p) => p.completed_at || p.stage === "completed").map((p) => p.id as string);
  const wanted = [...new Set([...ids, ...completedIds])];
  const [invoices, bookings] = wanted.length
    ? await Promise.all([
        db.from("ops_xero_invoice_links").select("project_id, total_incl_vat, xero_status, kind").in("project_id", wanted),
        db.from("ops_bookings").select("project_id, kind, status, start_at, end_at").in("project_id", wanted),
      ])
    : [{ data: [], error: null }, { data: [], error: null }];
  if (invoices.error || bookings.error) {
    return { rows: [], rates: null, error: (invoices.error ?? bookings.error)!.message };
  }

  const s = (settings.data ?? {}) as Record<string, unknown>;
  const labour = s.job_labour_rate_per_crew_day;
  const overhead = s.job_overhead_rate_per_site_day;
  const rates: JobRates | null =
    labour != null && overhead != null
      ? { labourPerCrewDayCents: toCents(labour as string), overheadPerSiteDayCents: toCents(overhead as string) }
      : null;

  return {
    rows: buildJobProfit(projects.data ?? [], orders.data ?? [], invoices.data ?? [], bookings.data ?? [], rates),
    rates,
    error: null,
  };
}
