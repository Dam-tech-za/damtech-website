"use server";

import { revalidatePath } from "next/cache";
import { assertAdmin } from "@/lib/auth/require-admin";
import { writeAuditLog } from "@/lib/auth/audit";
import { createClient } from "@/lib/supabase/server";
import { actionFailure, actionSuccess, describeActionError, type AdminActionState } from "@/lib/admin/action-state";
import { READ_ONLY_RULES, changedFields, parseBandForm, parseRuleValue, type PricingBand, type PricingRule } from "@/lib/pricing/bands";

const PAGE = "/admin/pricing/bands/";

/** Saves the editable fields of one price band. RLS (can_manage_pricing) guards the write too. */
export async function updateBandAction(_state: AdminActionState, form: FormData): Promise<AdminActionState> {
  try {
    const admin = await assertAdmin({ permission: "managePricing" });
    const id = String(form.get("id") ?? "");
    if (!id) return actionFailure("Missing band.");
    let patch;
    try {
      patch = parseBandForm(form);
    } catch (error) {
      return actionFailure(error instanceof Error ? error.message : "Check the values.");
    }
    const db = await createClient();
    const { data: before, error: readError } = await db.from("pricing_bands").select("*").eq("id", id).maybeSingle();
    if (readError) return actionFailure("Could not read the band. Try again.");
    if (!before) return actionFailure("That band no longer exists.");
    const changes = changedFields(before as PricingBand, patch);
    if (!Object.keys(changes).length) return actionSuccess("No changes.");
    const updated_at = new Date().toISOString();
    const { error } = await db.from("pricing_bands").update({ ...patch, updated_at }).eq("id", id);
    if (error) {
      return actionFailure(error.code === "23514" ? "The floor price cannot be above the list price." : "Could not save. You may not have rights to edit pricing.");
    }
    const b = before as PricingBand;
    await writeAuditLog({
      actorUserId: admin.user.id,
      actorEmail: admin.user.email,
      action: "pricing_band_updated",
      entityType: "pricing_band",
      entityId: id,
      beforeData: Object.fromEntries(Object.entries(changes).map(([k, [o]]) => [k, o])),
      afterData: Object.fromEntries(Object.entries(changes).map(([k, [, n]]) => [k, n])),
      metadata: { product: b.product, scope: b.scope, size_min: b.size_min, size_max: b.size_max, version: b.version },
    });
    revalidatePath(PAGE);
    return actionSuccess("Saved.");
  } catch (error) {
    return actionFailure(describeActionError(error));
  }
}

/** Saves one pricing rule value. auto_send_enabled is never written from the panel. */
export async function updateRuleAction(_state: AdminActionState, form: FormData): Promise<AdminActionState> {
  try {
    const admin = await assertAdmin({ permission: "managePricing" });
    const key = String(form.get("key") ?? "");
    if (!key) return actionFailure("Missing rule.");
    if (READ_ONLY_RULES[key]) return actionFailure(READ_ONLY_RULES[key]);
    let value: number;
    try {
      value = parseRuleValue(form.get("value"));
    } catch (error) {
      return actionFailure(error instanceof Error ? error.message : "Check the value.");
    }
    const db = await createClient();
    const { data: before, error: readError } = await db.from("pricing_rules").select("*").eq("key", key).maybeSingle();
    if (readError) return actionFailure("Could not read the rule. Try again.");
    if (!before) return actionFailure("That rule no longer exists.");
    const rule = before as PricingRule;
    if (Number(rule.value) === value) return actionSuccess("No changes.");
    const { error } = await db.from("pricing_rules").update({ value, updated_at: new Date().toISOString() }).eq("key", key);
    if (error) return actionFailure("Could not save. You may not have rights to edit pricing.");
    await writeAuditLog({
      actorUserId: admin.user.id,
      actorEmail: admin.user.email,
      action: "pricing_rule_updated",
      entityType: "pricing_rule",
      entityId: key,
      beforeData: { value: rule.value },
      afterData: { value },
      metadata: { unit: rule.unit, version: rule.version },
    });
    revalidatePath(PAGE);
    // Reservoir rules re-price the grid in the database; show the new prices on the calculator too.
    revalidatePath("/admin/pricing/reservoir-calculator/");
    return actionSuccess("Saved.");
  } catch (error) {
    return actionFailure(describeActionError(error));
  }
}
