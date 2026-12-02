"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { assertAdmin } from "@/lib/auth/require-admin";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { writeAuditLog } from "@/lib/auth/audit";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { SERVICE_OPTIONS } from "@/lib/form";
import { MANUAL_ORIGINS, type ManualOrigin } from "@/lib/rfq/origin";
import { softParseProjectSize } from "@/lib/rfq/soft-size-parse";
import { findOrCreateCustomer } from "@/lib/rfq/create-from-public";
import { runConfiguredRfqStatusSync } from "@/lib/rfq/xero-status-store";

export type NewEnquiryState = { ok: boolean; message: string; rfqId?: string; rfqNumber?: string } | null;

const clean = (v: FormDataEntryValue | null, max = 2000) => String(v ?? "").trim().slice(0, max);

/** WhatsApp, email or phone enquiry typed in by staff. Same rfqs list and pipeline as website enquiries. */
export async function createManualEnquiryAction(_state: NewEnquiryState, form: FormData): Promise<NewEnquiryState> {
  try {
    const admin = await assertAdmin({ roles: [...PERMISSIONS.manageRfqs] });
    const origin = clean(form.get("origin"), 20) as ManualOrigin;
    if (!(MANUAL_ORIGINS as readonly string[]).includes(origin)) return { ok: false, message: "Choose how the enquiry came in." };
    const name = clean(form.get("name"), 200);
    const phone = clean(form.get("phone"), 40);
    const email = clean(form.get("email"), 200).toLowerCase();
    const town = clean(form.get("town"), 200);
    const product = clean(form.get("product"), 120);
    const size = clean(form.get("size"), 300);
    const notes = clean(form.get("notes"), 4000);
    if (!name) return { ok: false, message: "Enter the customer's name." };
    if (!phone && !email) return { ok: false, message: "Enter a phone number or an email address." };
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, message: "The email address is not valid." };
    if (!(SERVICE_OPTIONS as readonly string[]).includes(product)) return { ok: false, message: "Choose the product." };

    const db = createServiceRoleClient();
    const { data: number, error: numberError } = await db.rpc("next_rfq_number");
    if (numberError || typeof number !== "string") throw new Error("Could not allocate an enquiry number.");
    const customerId = await findOrCreateCustomer({ name, company: "", email, phone, province: "" });
    const soft = softParseProjectSize(size);
    const { data: rfq, error } = await db
      .from("rfqs")
      .insert({
        rfq_number: number,
        status: "new",
        source: origin,
        enquiry_channel: "admin_created",
        customer_id: customerId,
        contact_name: name,
        email: email || null,
        phone: phone || null,
        town: town || null,
        project_location: town || null,
        service_required: product,
        project_description: notes || null,
        approximate_project_size: size || null,
        approximate_project_size_text: size || null,
        estimated_area_m2: soft.estimated_area_m2,
        estimated_capacity_kl: soft.estimated_capacity_kl,
        estimated_diameter_m: soft.estimated_diameter_m,
        estimated_height_m: soft.estimated_height_m,
        measurement_status: "information_not_yet_confirmed",
        preferred_contact_method: origin === "email" ? "email" : origin === "whatsapp" ? "whatsapp" : "phone",
        submitted_at: new Date().toISOString(),
      })
      .select("id, rfq_number")
      .single();
    if (error || !rfq) throw new Error(error?.message ?? "Could not save the enquiry.");
    await db.from("rfq_events").insert({
      rfq_id: rfq.id,
      actor_user_id: admin.user.id,
      actor_email: admin.profile.email,
      event_type: "created",
      message: `Entered by ${admin.profile.full_name ?? admin.profile.email} (${origin})`,
    });
    await writeAuditLog({ actorUserId: admin.user.id, actorEmail: admin.profile.email, action: "rfq_created_manual", entityType: "rfq", entityId: rfq.id, afterData: { origin, product } });
    revalidatePath("/admin/rfqs/");
    return { ok: true, message: `${rfq.rfq_number} saved.`, rfqId: rfq.id, rfqNumber: rfq.rfq_number };
  } catch (error) {
    return { ok: false, message: error instanceof Error && !("code" in error) ? error.message : "The enquiry could not be saved. Please try again." };
  }
}

const PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);

/** Signed upload for a photo on an enquiry, for staff. */
export async function createStaffUploadUrlAction(input: { rfqId: string; fileName: string; mimeType: string; fileSize: number }) {
  await assertAdmin({ roles: [...PERMISSIONS.manageRfqs] });
  if (!PHOTO_TYPES.has(input.mimeType)) return { ok: false as const, error: `${input.fileName}: only photos (JPG, PNG, WebP) or PDF.` };
  if (input.fileSize <= 0 || input.fileSize > 20 * 1024 * 1024) return { ok: false as const, error: `${input.fileName}: over 20 MB.` };
  const db = createServiceRoleClient();
  const { data: rfq } = await db.from("rfqs").select("id").eq("id", input.rfqId).maybeSingle();
  if (!rfq) return { ok: false as const, error: "Enquiry not found." };
  const ext = { "application/pdf": "pdf", "image/png": "png", "image/webp": "webp" }[input.mimeType] ?? "jpg";
  const path = `${input.rfqId}/${randomBytes(16).toString("hex")}.${ext}`;
  const { data, error } = await db.storage.from("rfq-attachments").createSignedUploadUrl(path);
  if (error || !data) return { ok: false as const, error: "Could not prepare the upload." };
  await db.from("rfq_attachments").insert({
    rfq_id: input.rfqId,
    storage_path: path,
    file_name: input.fileName.slice(0, 200),
    mime_type: input.mimeType,
    file_size: input.fileSize,
    category: "site_photographs",
    uploaded_via: "admin",
  });
  return { ok: true as const, path, token: data.token };
}

/** "Update from Xero" on the enquiry list (full-access admins). Read-only on Xero. */
export async function refreshXeroStatusesAction(): Promise<{ ok: boolean; message: string }> {
  try {
    await assertAdmin({ roles: ["owner", "admin"] });
    const result = await runConfiguredRfqStatusSync();
    if ("skipped" in result) return { ok: false, message: "The Xero bridge is not configured on this server." };
    revalidatePath("/admin/rfqs/");
    const parts = [`${result.updated} updated`, `${result.linked} added to an existing enquiry`, `${result.imported} new from Xero`];
    return { ok: result.errors.length === 0, message: `Xero checked: ${parts.join(", ")}.${result.errors.length ? ` ${result.errors.length} could not be updated.` : ""}` };
  } catch (error) {
    return { ok: false, message: error instanceof Error && !("code" in error) ? `Xero check failed: ${error.message}` : "Xero check failed." };
  }
}
