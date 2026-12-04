import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { isSupabaseServiceConfigured } from "@/lib/supabase/env";
import { createXeroBridgeClient, xeroBridgeConfigFromEnv } from "@/lib/operations/xero-bridge";
import { daysBefore } from "@/lib/operations/sync";
import { todayInSouthAfrica } from "@/lib/operations/lifecycle";
import { runRfqQuoteStatusSync, type QuoteLink, type RfqLink, type StatusSyncResult, type StatusSyncStore } from "./xero-status-sync";

/** Quotes sent from 20 Oct 2026 are in the one enquiry list (operations backfill, 2 Dec 2026). */
export const XERO_IMPORT_FROM = "2026-10-20";

export function createRfqStatusStore(db: SupabaseClient): StatusSyncStore {
  return {
    async linkedRfqs() {
      const { data, error } = await db
        .from("rfqs")
        .select("id, status, xero_quote_id, xero_quote_number, xero_quote_status, created_at, rfq_number, email, company_name, contact_name, internal_notes, project_description")
        .neq("status", "spam");
      if (error) throw new Error(error.message);
      return (data ?? []) as RfqLink[];
    },
    async quoteLinks() {
      const { data, error } = await db.from("rfq_xero_quotes").select("rfq_id, xero_quote_id, quote_number, status, is_primary");
      if (error) throw new Error(error.message);
      return (data ?? []) as QuoteLink[];
    },
    async upsertLink(link) {
      const { error } = await db
        .from("rfq_xero_quotes")
        .upsert({ ...link, updated_at: new Date().toISOString() }, { onConflict: "xero_quote_id" });
      if (error) throw new Error(error.message);
    },
    async updateRfq(id, patch) {
      const { error } = await db.from("rfqs").update(patch).eq("id", id);
      if (error) throw new Error(error.message);
    },
    async importQuote(q) {
      const { data: number, error: numberError } = await db.rpc("next_rfq_number");
      if (numberError || typeof number !== "string") throw new Error(numberError?.message ?? "no enquiry number");
      const { data, error } = await db
        .from("rfqs")
        .insert({
          rfq_number: number,
          status: "quote_sent",
          source: "xero_import",
          enquiry_channel: "admin_created",
          contact_name: q.contact?.trim() || "Unknown (from Xero)",
          project_description: q.title ?? null,
          submitted_at: q.date ? `${q.date}T08:00:00+02:00` : new Date().toISOString(),
          xero_quote_id: q.id,
          xero_quote_number: q.number,
          xero_quote_status: q.status,
          xero_quote_allocated_at: new Date().toISOString(),
          internal_notes: `Added by the Xero status sync: quote ${q.number} was sent from Xero with no enquiry in the list.`,
        })
        .select("id")
        .single();
      if (error) {
        // Another run (or the operations session) linked it first: the unique index wins.
        if (error.code === "23505") return null;
        throw new Error(error.message);
      }
      await db.from("rfq_xero_quotes").upsert(
        { rfq_id: data.id, xero_quote_id: q.id, quote_number: q.number, status: q.status, is_primary: true, linked_by: "import" },
        { onConflict: "xero_quote_id" },
      );
      await db.from("rfq_events").insert({ rfq_id: data.id, event_type: "xero_import", message: `Created from Xero quote ${q.number} (${q.status})`, metadata: { xero_quote_id: q.id } });
      return number;
    },
    async logEvent(rfqId, message, detail) {
      await db.from("rfq_events").insert({ rfq_id: rfqId, event_type: "xero_quote_status", message, metadata: detail });
    },
  };
}

export async function runConfiguredRfqStatusSync(): Promise<StatusSyncResult | { skipped: "bridge_not_configured" }> {
  const config = xeroBridgeConfigFromEnv();
  if (!config || !isSupabaseServiceConfigured()) return { skipped: "bridge_not_configured" };
  return runRfqQuoteStatusSync(createXeroBridgeClient(config), createRfqStatusStore(createServiceRoleClient()), {
    dateFrom: daysBefore(todayInSouthAfrica(), 120),
    importFrom: XERO_IMPORT_FROM,
  });
}
