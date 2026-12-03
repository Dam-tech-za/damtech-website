"use client";

import { AdminActionForm, AdminSubmitButton } from "@/components/admin/ui";
import { updateBandAction } from "@/app/admin/pricing/bands/actions";
import { sizeRange, type PricingBand } from "@/lib/pricing/bands";

const money = (n: number) => `R ${Number(n).toLocaleString("en-ZA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** One price band; editable fields are inputs when the viewer may manage pricing. */
export function PricingBandRow({ band, canEdit }: { band: PricingBand; canEdit: boolean }) {
  const range = sizeRange(band);
  if (!canEdit) {
    return (
      <div className={`pricing-band${band.active ? "" : " pricing-band--inactive"}`} role="row">
        <span role="cell" className="pricing-band__size">{range}</span>
        <span role="cell">{money(band.list_price)}</span>
        <span role="cell">{money(band.floor_price)}</span>
        <span role="cell">{band.site_days ?? "—"}</span>
        <span role="cell">{band.thin_margin ? "Yes" : "No"}</span>
        <span role="cell">{band.flags ?? ""}</span>
        <span role="cell">{band.active ? "Active" : "Off"}</span>
      </div>
    );
  }
  const id = (f: string) => `band-${band.id}-${f}`;
  return (
    <AdminActionForm action={updateBandAction} className={`pricing-band${band.active ? "" : " pricing-band--inactive"}`}>
      <input type="hidden" name="id" value={band.id} />
      <span className="pricing-band__size">{range}</span>
      <label className="pricing-band__field">
        <span className="sr-only">List price for {range}</span>
        <input id={id("list")} name="list_price" className="admin-input" inputMode="decimal" defaultValue={String(band.list_price)} required />
      </label>
      <label className="pricing-band__field">
        <span className="sr-only">Floor price for {range}</span>
        <input id={id("floor")} name="floor_price" className="admin-input" inputMode="decimal" defaultValue={String(band.floor_price)} required />
      </label>
      <label className="pricing-band__field">
        <span className="sr-only">Site days for {range}</span>
        <input id={id("days")} name="site_days" className="admin-input" inputMode="decimal" defaultValue={band.site_days === null ? "" : String(band.site_days)} />
      </label>
      <label className="pricing-band__check">
        <input type="checkbox" name="thin_margin" defaultChecked={band.thin_margin} />
        <span className="sr-only">Thin margin for {range}</span>
      </label>
      <label className="pricing-band__field">
        <span className="sr-only">Flags for {range}</span>
        <input id={id("flags")} name="flags" className="admin-input" defaultValue={band.flags ?? ""} />
      </label>
      <label className="pricing-band__check">
        <input type="checkbox" name="active" defaultChecked={band.active} />
        <span className="sr-only">Active for {range}</span>
      </label>
      <AdminSubmitButton variant="secondary">Save</AdminSubmitButton>
    </AdminActionForm>
  );
}
