/**
 * Server-side reads and writes for the automation tables (service role; callers
 * check the admin role first). Rates and rules live only in the database.
 */
import "server-only";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import type { AuthorityRule } from "./authority.ts";

export type OpsRule = { key: string; value: unknown; version: number; note: string | null; changed_at: string; changed_by: string | null };
export type ApprovalRow = {
  id: string;
  quote_run_id: string;
  quote_id: string | null;
  status: "pending" | "approved" | "rejected" | "sent" | "failed";
  reasons: string[];
  total_incl_vat: number | null;
  gp_pct: number | null;
  gp_per_site_day: number | null;
  distance_km: number | null;
  decided_at: string | null;
  decision_note: string | null;
  created_at: string;
  run: { engine: string | null; parameter_version: string | null; review: { verdict?: string; findings?: { check: string; severity: string; message: string }[] } | null; rfq_id: string | null; stage: string } | null;
  quote: { quote_number: string | null; title: string | null; status: string | null } | null;
};

export async function loadOpsRules(): Promise<OpsRule[]> {
  const db = createServiceRoleClient();
  const { data, error } = await db.from("ops_rules").select("key, value, version, note, changed_at, changed_by").order("key");
  if (error) throw new Error(`Could not read the automation rules: ${error.message}`);
  return (data ?? []) as OpsRule[];
}

export async function loadAuthorityRules(): Promise<AuthorityRule[]> {
  const db = createServiceRoleClient();
  const { data, error } = await db.from("ops_authority_rules").select("id, position, name, product, conditions, action, enabled").order("position");
  if (error) throw new Error(`Could not read the approval rules: ${error.message}`);
  return (data ?? []) as AuthorityRule[];
}

export async function isAutoSendEnabled(): Promise<boolean> {
  const db = createServiceRoleClient();
  const { data } = await db.from("ops_rules").select("value").eq("key", "auto_send_enabled").maybeSingle();
  return data?.value === true;
}

/** Change a rule's value: bump its version and copy the new value to the history. */
export async function saveOpsRule(key: string, value: unknown, adminId: string, note: string | null): Promise<void> {
  const db = createServiceRoleClient();
  const { data: current, error: readError } = await db.from("ops_rules").select("version").eq("key", key).maybeSingle();
  if (readError) throw new Error(readError.message);
  const version = (current?.version ?? 0) + 1;
  const changed_at = new Date().toISOString();
  const row = { key, value, version, note, changed_by: adminId, changed_at };
  const { error } = await db.from("ops_rules").upsert(row, { onConflict: "key" });
  if (error) throw new Error(error.message);
  const { error: histError } = await db.from("ops_rule_history").insert(row);
  if (histError) throw new Error(histError.message);
}

export async function setAuthorityRuleEnabled(id: string, enabled: boolean, adminId: string): Promise<void> {
  const db = createServiceRoleClient();
  const { error } = await db.from("ops_authority_rules").update({ enabled, changed_by: adminId, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function loadApprovals(status: "pending" | "decided"): Promise<ApprovalRow[]> {
  const db = createServiceRoleClient();
  let query = db
    .from("ops_approvals")
    .select(
      "id, quote_run_id, quote_id, status, reasons, total_incl_vat, gp_pct, gp_per_site_day, distance_km, decided_at, decision_note, created_at, run:ops_quote_runs(engine, parameter_version, review, rfq_id, stage), quote:quotes(quote_number, title, status)",
    )
    .order("created_at", { ascending: status === "pending" })
    .limit(100);
  query = status === "pending" ? query.eq("status", "pending") : query.neq("status", "pending");
  const { data, error } = await query;
  if (error) throw new Error(`Could not read the approval inbox: ${error.message}`);
  return (data ?? []) as unknown as ApprovalRow[];
}

/**
 * Record a decision. Phase 1 records it only: nothing is sent to Xero or the
 * customer from here until the send step (Phase 2) is switched on.
 */
export async function decideApproval(id: string, decision: "approved" | "rejected", adminId: string, note: string | null): Promise<void> {
  const db = createServiceRoleClient();
  const { data: row, error: readError } = await db.from("ops_approvals").select("status, total_incl_vat, quote_run_id").eq("id", id).maybeSingle();
  if (readError) throw new Error(readError.message);
  if (!row) throw new Error("This approval no longer exists.");
  if (row.status !== "pending") throw new Error("This quote has already been decided.");
  const decided_at = new Date().toISOString();
  const { error } = await db
    .from("ops_approvals")
    .update({
      status: decision,
      decided_by: adminId,
      decided_at,
      decision_note: note,
      approved_total_incl_vat: decision === "approved" ? row.total_incl_vat : null,
    })
    .eq("id", id)
    .eq("status", "pending");
  if (error) throw new Error(error.message);
  await db.from("ops_quote_runs").update({ stage: decision, updated_at: decided_at }).eq("id", row.quote_run_id);
}
