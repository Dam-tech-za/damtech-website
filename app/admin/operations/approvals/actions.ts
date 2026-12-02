"use server";

import { revalidatePath } from "next/cache";
import { assertAdmin } from "@/lib/auth/require-admin";
import { writeAuditLog } from "@/lib/auth/audit";
import { actionFailure, actionSuccess, describeActionError, type AdminActionState } from "@/lib/admin/action-state";
import { decideApproval, saveOpsRule, setAuthorityRuleEnabled } from "@/lib/ops-pricing/store";
import { runQuotePipeline } from "@/lib/ops-pricing/pipeline";
import { mapRfqToInput, type MappingOverrides } from "@/lib/ops-pricing/rfq-mapping";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { REQUEST_FLAGS, type RequestFlag } from "@/lib/ops-pricing/pipeline-core";

/** Full-access admins only (owner decision 1 Dec 2026: André and Anro). */
const APPROVERS = ["owner", "admin"] as const;

export async function decideApprovalAction(_state: AdminActionState, form: FormData): Promise<AdminActionState> {
  try {
    const admin = await assertAdmin({ roles: [...APPROVERS] });
    const id = String(form.get("id") ?? "");
    const decision = form.get("decision") === "approve" ? "approved" : "rejected";
    const note = String(form.get("note") ?? "").trim() || null;
    if (!id) return actionFailure("Missing approval.");
    if (decision === "rejected" && !note) return actionFailure("Say why it is rejected.");
    await decideApproval(id, decision, admin.profile.id, note);
    await writeAuditLog({
      actorUserId: admin.user.id, actorEmail: admin.profile.email,
      action: decision === "approved" ? "ops_quote_approved" : "ops_quote_rejected",
      entityType: "ops_approval",
      entityId: id,
      afterData: { decision, note },
    });
    revalidatePath("/admin/operations/approvals/");
    return actionSuccess(decision === "approved" ? "Approved. Sending is not switched on yet, so nothing went to the customer." : "Rejected.");
  } catch (error) {
    return actionFailure(describeActionError(error));
  }
}

export async function setAutoSendAction(_state: AdminActionState, form: FormData): Promise<AdminActionState> {
  try {
    const admin = await assertAdmin({ roles: ["owner"] });
    const on = form.get("auto_send") === "on";
    await saveOpsRule("auto_send_enabled", on, admin.profile.id, on ? "Switched on in the admin panel" : "Switched off in the admin panel");
    await writeAuditLog({ actorUserId: admin.user.id, actorEmail: admin.profile.email, action: "ops_auto_send_changed", entityType: "ops_rule", entityId: "auto_send_enabled", afterData: { value: on } });
    revalidatePath("/admin/settings/automation/");
    return actionSuccess(on ? "Auto-send is ON for the rules that allow it." : "Auto-send is OFF: every quote goes to the inbox.");
  } catch (error) {
    return actionFailure(describeActionError(error));
  }
}

export async function saveRuleAction(_state: AdminActionState, form: FormData): Promise<AdminActionState> {
  try {
    const admin = await assertAdmin({ roles: [...APPROVERS] });
    const key = String(form.get("key") ?? "");
    if (!key || key === "auto_send_enabled") return actionFailure("This setting cannot be changed here.");
    let value: unknown;
    try {
      value = JSON.parse(String(form.get("value") ?? ""));
    } catch {
      return actionFailure("The value is not valid. Keep the same layout (quotes, commas and brackets).");
    }
    const note = String(form.get("note") ?? "").trim() || null;
    await saveOpsRule(key, value, admin.profile.id, note);
    await writeAuditLog({ actorUserId: admin.user.id, actorEmail: admin.profile.email, action: "ops_rule_changed", entityType: "ops_rule", entityId: key, afterData: { value, note } });
    revalidatePath("/admin/settings/automation/");
    return actionSuccess("Saved. The previous value is kept in the history.");
  } catch (error) {
    return actionFailure(describeActionError(error));
  }
}

export async function toggleAuthorityRuleAction(_state: AdminActionState, form: FormData): Promise<AdminActionState> {
  try {
    const admin = await assertAdmin({ roles: [...APPROVERS] });
    const id = String(form.get("id") ?? "");
    const enabled = form.get("enabled") === "true";
    await setAuthorityRuleEnabled(id, enabled, admin.profile.id);
    await writeAuditLog({ actorUserId: admin.user.id, actorEmail: admin.profile.email, action: "ops_authority_rule_changed", entityType: "ops_authority_rule", entityId: id, afterData: { enabled } });
    revalidatePath("/admin/settings/automation/");
    return actionSuccess(enabled ? "Rule switched on." : "Rule switched off.");
  } catch (error) {
    return actionFailure(describeActionError(error));
  }
}

const ENGINE_NAMES = ["pvc", "torch_on", "hdpe", "ringbeam", "reservoir"] as const;

/** Price an enquiry by hand: calculator input in, reviewed quote into the inbox. Nothing is sent. */
export async function runPipelineAction(_state: AdminActionState, form: FormData): Promise<AdminActionState> {
  try {
    const admin = await assertAdmin({ roles: [...APPROVERS] });
    const engine = String(form.get("engine") ?? "") as (typeof ENGINE_NAMES)[number];
    if (!ENGINE_NAMES.includes(engine)) return actionFailure("Choose a product.");
    let input: Record<string, unknown>;
    try {
      input = JSON.parse(String(form.get("input") ?? "")) as Record<string, unknown>;
      if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("not an object");
    } catch {
      return actionFailure("The calculator input is not valid JSON (for example {\"diameter_m\": 6, \"rows\": 3}).");
    }
    const priceText = String(form.get("customer_price") ?? "").replace(/[R\s,]/g, "");
    const customerPrice = priceText ? Number(priceText) : null;
    if (customerPrice !== null && !Number.isFinite(customerPrice)) return actionFailure("The customer price is not a number.");
    const flags = form.getAll("flags").map(String).filter((f): f is RequestFlag => (REQUEST_FLAGS as readonly string[]).includes(f));
    const rfqId = String(form.get("rfq_id") ?? "").trim() || null;
    const result = await runQuotePipeline({
      engine,
      input,
      rfqId,
      request: { text: String(form.get("request") ?? "").trim() || undefined, customer_price_incl_vat: customerPrice, flags },
    });
    await writeAuditLog({ actorUserId: admin.user.id, actorEmail: admin.profile.email, action: "ops_quote_priced", entityType: "ops_quote_run", entityId: result.runId, afterData: { engine, decision: result.decision } });
    revalidatePath("/admin/operations/approvals/");
    return actionSuccess("Priced and reviewed. It is in the inbox below.");
  } catch (error) {
    return actionFailure(describeActionError(error));
  }
}

/** Price a website enquiry: the enquiry fills the calculator input; the estimator adds what is missing. */
export async function priceRfqAction(_state: AdminActionState, form: FormData): Promise<AdminActionState> {
  try {
    const admin = await assertAdmin({ roles: [...APPROVERS] });
    const ref = String(form.get("rfq") ?? "").trim();
    if (!ref) return actionFailure("Enter the enquiry number.");
    const db = createServiceRoleClient();
    const isUuid = /^[0-9a-f-]{36}$/i.test(ref);
    const { data: rfq, error } = await db
      .from("rfqs")
      .select(
        "id, rfq_number, service_required, services_requested, company_name, contact_name, town, project_location, province, project_description, approximate_project_size, approximate_project_size_text, material_preference, estimated_area_m2, estimated_capacity_kl, estimated_diameter_m, estimated_height_m, measurement_travel_km",
      )
      .eq(isUuid ? "id" : "rfq_number", ref)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!rfq) return actionFailure(`No enquiry ${ref}.`);

    const overrides: MappingOverrides = {};
    const extra = String(form.get("extra") ?? "").trim();
    if (extra) {
      try {
        Object.assign(overrides, JSON.parse(extra));
      } catch {
        return actionFailure("The extra calculator values are not valid JSON (for example {\"thickness_mm\": 1.5}).");
      }
    }
    const km = Number(String(form.get("one_way_km") ?? "").replace(",", "."));
    if (km > 0) overrides.one_way_km = km;
    const cap = Number(String(form.get("capacity_kl") ?? "").replace(",", "."));
    if (cap > 0) overrides.capacity_kl = cap;

    const mapped = mapRfqToInput(rfq, overrides);
    if (!mapped.engine || mapped.missing.length) {
      return actionFailure(`${rfq.rfq_number ?? "This enquiry"} needs: ${mapped.missing.join("; ")}.`);
    }
    const priceText = String(form.get("customer_price") ?? "").replace(/[R\s,]/g, "");
    const result = await runQuotePipeline({
      engine: mapped.engine,
      input: mapped.input,
      rfqId: rfq.id,
      capacityKl: mapped.capacity_kl,
      assumptions: [...mapped.assumptions, ...(overrides.one_way_km && !rfq.measurement_travel_km ? ["One-way distance entered by the estimator (say so in the email if it is an estimate)"] : [])],
      request: {
        text: mapped.request_text,
        customer_price_incl_vat: priceText ? Number(priceText) : null,
        flags: form.getAll("flags").map(String).filter((f): f is RequestFlag => (REQUEST_FLAGS as readonly string[]).includes(f)),
      },
    });
    await writeAuditLog({ actorUserId: admin.user.id, actorEmail: admin.profile.email, action: "ops_quote_priced", entityType: "ops_quote_run", entityId: result.runId, afterData: { rfq: rfq.rfq_number, engine: mapped.engine, decision: result.decision } });
    revalidatePath("/admin/operations/approvals/");
    return actionSuccess(`${rfq.rfq_number} priced and reviewed. It is in the inbox below.`);
  } catch (error) {
    return actionFailure(error instanceof Error && !("code" in error) ? error.message : describeActionError(error));
  }
}
