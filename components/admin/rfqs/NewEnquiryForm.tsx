"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { NewEnquiryState } from "@/app/admin/rfqs/new/actions";
import { createManualEnquiryAction, createStaffUploadUrlAction } from "@/app/admin/rfqs/new/actions";

const ORIGINS = [
  ["whatsapp", "WhatsApp"],
  ["email", "Email"],
  ["phone", "Phone"],
] as const;

export function NewEnquiryForm({ products }: { products: readonly string[] }) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState<NewEnquiryState, FormData>(createManualEnquiryAction, null);
  const [files, setFiles] = useState<File[]>([]);
  const [uploadNote, setUploadNote] = useState<string | null>(null);

  // After the enquiry is saved: upload the photos, then open the enquiry.
  useEffect(() => {
    if (!state?.ok || !state.rfqId) return;
    const rfqId = state.rfqId;
    let cancelled = false;
    (async () => {
      const failed: string[] = [];
      for (const [i, file] of files.entries()) {
        if (cancelled) return;
        setUploadNote(`Uploading photo ${i + 1} of ${files.length}…`);
        const prepared = await createStaffUploadUrlAction({ rfqId, fileName: file.name, mimeType: file.type, fileSize: file.size });
        if (!prepared.ok) {
          failed.push(prepared.error);
          continue;
        }
        const { error } = await createClient().storage.from("rfq-attachments").uploadToSignedUrl(prepared.path, prepared.token, file);
        if (error) failed.push(`${file.name}: ${error.message}`);
      }
      if (failed.length) {
        setUploadNote(`Saved, but some files did not upload: ${failed.join("; ")}. Add them on the enquiry page.`);
        return;
      }
      router.push(`/admin/rfqs/${rfqId}/`);
    })();
    return () => {
      cancelled = true;
    };
  }, [state, files, router]);

  return (
    <form action={formAction} className="new-enquiry">
      <fieldset className="new-enquiry__origin">
        <legend>Came in by</legend>
        {ORIGINS.map(([value, label], i) => (
          <label key={value} className="new-enquiry__chip">
            <input type="radio" name="origin" value={value} defaultChecked={i === 0} required /> {label}
          </label>
        ))}
      </fieldset>
      <label className="admin-field">
        <span>Name</span>
        <input name="name" className="admin-input" required autoComplete="off" />
      </label>
      <label className="admin-field">
        <span>Phone</span>
        <input name="phone" type="tel" className="admin-input" autoComplete="off" />
      </label>
      <label className="admin-field">
        <span>Email (optional)</span>
        <input name="email" type="email" className="admin-input" autoComplete="off" />
      </label>
      <label className="admin-field">
        <span>Town / site</span>
        <input name="town" className="admin-input" />
      </label>
      <label className="admin-field">
        <span>Product</span>
        <select name="product" className="admin-input" required defaultValue="">
          <option value="" disabled>Choose…</option>
          {products.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
      </label>
      <label className="admin-field">
        <span>Size</span>
        <input name="size" className="admin-input" placeholder="e.g. 100 kL, 1 200 m², 6 m × 2.4 m" />
      </label>
      <label className="admin-field">
        <span>Notes</span>
        <textarea name="notes" className="admin-input" rows={4} placeholder="What they asked for, in their words" />
      </label>
      <label className="admin-field">
        <span>Photos (optional)</span>
        <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" multiple onChange={(e) => setFiles(Array.from(e.target.files ?? []))} />
      </label>
      <button type="submit" className="admin-btn admin-btn--primary" disabled={pending || Boolean(state?.ok)}>
        {pending ? "Saving…" : "Save enquiry"}
      </button>
      {state ? (
        <p className={`admin-action-message admin-action-message--${state.ok ? "success" : "error"}`} role={state.ok ? "status" : "alert"}>
          {state.message} {uploadNote}
        </p>
      ) : null}
    </form>
  );
}
