"use server";

import { revalidatePath } from "next/cache";
import { assertAdmin } from "@/lib/auth/require-admin";
import { writeAuditLog } from "@/lib/auth/audit";
import { createClient } from "@/lib/supabase/server";
import { actionFailure, actionSuccess, describeActionError, type AdminActionState } from "@/lib/admin/action-state";
import { changedFields } from "@/lib/pricing/bands";
import { ANCHOR_STATUSES, type CostAnchor } from "@/lib/pricing/reservoir-grid";

/** Saves one supplier cost anchor (cost, quote ref, quote date, status, note). RLS guards the write too. */
export async function updateAnchorAction(_state: AdminActionState, form: FormData): Promise<AdminActionState> {
  try {
    const admin = await assertAdmin({ permission: "managePricing" });
    const key = String(form.get("key") ?? "");
    if (!key) return actionFailure("Missing cost.");
    const costText = String(form.get("cost") ?? "").trim().replace(/\s/g, "").replace(",", ".");
    const cost = Number(costText);
    if (costText === "" || !Number.isFinite(cost) || cost < 0) return actionFailure("The cost must be a number of 0 or more.");
    const status = String(form.get("status") ?? "");
    if (!(ANCHOR_STATUSES as readonly string[]).includes(status)) return actionFailure("Choose a status.");
    const quoteDate = String(form.get("quote_date") ?? "").trim();
    if (quoteDate && !/^\d{4}-\d{2}-\d{2}$/.test(quoteDate)) return actionFailure("The quote date must be a date.");
    const patch = {
      cost,
      quote_ref: String(form.get("quote_ref") ?? "").trim() || null,
      quote_date: quoteDate || null,
      status,
      note: String(form.get("note") ?? "").trim() || null,
    };
    const db = await createClient();
    const { data: before, error: readError } = await db.from("reservoir_cost_anchors").select("*").eq("key", key).maybeSingle();
    if (readError) return actionFailure("Could not read the cost. Try again.");
    if (!before) return actionFailure("That cost no longer exists.");
    const changes = changedFields(before as CostAnchor, patch);
    if (!Object.keys(changes).length) return actionSuccess("No changes.");
    const { error } = await db.from("reservoir_cost_anchors").update({ ...patch, updated_at: new Date().toISOString() }).eq("key", key);
    if (error) return actionFailure("Could not save. You may not have rights to edit pricing.");
    const a = before as CostAnchor;
    await writeAuditLog({
      actorUserId: admin.user.id,
      actorEmail: admin.user.email,
      action: "reservoir_cost_anchor_updated",
      entityType: "reservoir_cost_anchor",
      entityId: key,
      beforeData: Object.fromEntries(Object.entries(changes).map(([k, [o]]) => [k, o])),
      afterData: Object.fromEntries(Object.entries(changes).map(([k, [, n]]) => [k, n])),
      metadata: { unit: a.unit, supplier: a.supplier },
    });
    revalidatePath("/admin/pricing/reservoir-calculator/");
    return actionSuccess("Saved. Ask the operations session to recompute the price grid.");
  } catch (error) {
    return actionFailure(describeActionError(error));
  }
}
