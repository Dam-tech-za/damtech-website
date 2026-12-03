"use client";

import { AdminActionForm, AdminSubmitButton } from "@/components/admin/ui";
import { updateAnchorAction } from "@/app/admin/pricing/reservoir-calculator/actions";
import { ANCHOR_STATUSES, anchorValidUntil, type CostAnchor } from "@/lib/pricing/reservoir-grid";

/** One supplier cost anchor; cost, quote ref, quote date, status and note are editable. */
export function ReservoirAnchorRow({ anchor, canEdit, today }: { anchor: CostAnchor; canEdit: boolean; today: string }) {
  const validUntil = anchorValidUntil(anchor);
  const expired = validUntil !== null && validUntil < today;
  const head = (
    <div className="reservoir-anchor__head">
      <strong>{anchor.label}</strong>
      <span>{[anchor.supplier, anchor.unit].filter(Boolean).join(" · ")}</span>
      {validUntil ? (
        <span className={expired ? "reservoir-anchor__expired" : undefined}>{expired ? `Quote expired ${validUntil}` : `Valid until ${validUntil}`}</span>
      ) : null}
    </div>
  );
  if (!canEdit) {
    return (
      <div className="reservoir-anchor">
        {head}
        <p>R {Number(anchor.cost).toFixed(2)} · {anchor.status}{anchor.quote_ref ? ` · ${anchor.quote_ref}` : ""}{anchor.quote_date ? ` · ${anchor.quote_date}` : ""}</p>
        {anchor.note ? <p className="reservoir-anchor__note">{anchor.note}</p> : null}
      </div>
    );
  }
  const id = (f: string) => `anchor-${anchor.key}-${f}`;
  return (
    <AdminActionForm action={updateAnchorAction} className="reservoir-anchor">
      <input type="hidden" name="key" value={anchor.key} />
      {head}
      <div className="reservoir-anchor__fields">
        <label className="admin-field" htmlFor={id("cost")}>
          <span>Cost ({anchor.unit})</span>
          <input id={id("cost")} name="cost" className="admin-input" inputMode="decimal" defaultValue={String(anchor.cost)} required />
        </label>
        <label className="admin-field" htmlFor={id("ref")}>
          <span>Quote ref</span>
          <input id={id("ref")} name="quote_ref" className="admin-input" defaultValue={anchor.quote_ref ?? ""} />
        </label>
        <label className="admin-field" htmlFor={id("date")}>
          <span>Quote date</span>
          <input id={id("date")} name="quote_date" type="date" className="admin-input" defaultValue={anchor.quote_date ?? ""} />
        </label>
        <label className="admin-field" htmlFor={id("status")}>
          <span>Status</span>
          <select id={id("status")} name="status" className="admin-input" defaultValue={anchor.status}>
            {ANCHOR_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <label className="admin-field reservoir-anchor__note-field" htmlFor={id("note")}>
          <span>Note</span>
          <input id={id("note")} name="note" className="admin-input" defaultValue={anchor.note ?? ""} />
        </label>
        <AdminSubmitButton variant="secondary">Save</AdminSubmitButton>
      </div>
    </AdminActionForm>
  );
}
