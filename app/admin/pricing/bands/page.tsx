import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/require-admin";
import { canPerform } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { AdminEmptyState, AdminErrorState, AdminPageHeader, AdminPanel } from "@/components/admin/ui";
import { PricingBandRow } from "@/components/admin/pricing/PricingBandRow";
import { PricingRuleRow } from "@/components/admin/pricing/PricingRuleRow";
import { groupBands, labelFor, type PricingBand, type PricingRule } from "@/lib/pricing/bands";

export const metadata: Metadata = { title: "Price bands" };

export default async function PricingBandsPage() {
  const admin = await requireAdmin({ permission: "viewCostPrices" });
  const canEdit = canPerform(admin.profile.role, "managePricing");
  const db = await createClient();
  const [bandsResult, rulesResult] = await Promise.all([
    db.from("pricing_bands").select("*").order("product").order("scope").order("size_min"),
    db.from("pricing_rules").select("*").order("key"),
  ]);
  if (bandsResult.error || rulesResult.error) {
    return <AdminErrorState title="Could not load price bands" message="Try again. If it keeps failing, check that your role may view internal costs." />;
  }
  const groups = groupBands((bandsResult.data ?? []) as PricingBand[]);
  const rules = (rulesResult.data ?? []) as PricingRule[];
  const versions = [...new Set([...(bandsResult.data ?? []), ...rules].map((r) => (r as { version: string }).version))].join(", ");

  return (
    <div className="admin-stack--page">
      <AdminPageHeader
        title="Price bands"
        description={`List and floor prices per size band, and the pricing rules quotes are checked against. Prices are rand per kL or m² of the whole quote, excl. VAT.${versions ? ` Version ${versions}.` : ""}`}
        secondaryAction={{ href: "/admin/pricing/", label: "Pricing", variant: "secondary" }}
      />
      {canEdit ? null : <p className="admin-help-text">You can view these values. Owners, admins and estimators can change them.</p>}

      {groups.length ? (
        groups.map((group) => (
          <AdminPanel key={group.product} title={labelFor(group.product)}>
            {group.scopes.map(({ scope, bands }) => (
              <section key={scope} className="pricing-bands" aria-label={`${labelFor(group.product)}, ${scope}`}>
                <h3 className="pricing-bands__scope">{labelFor(scope)}</h3>
                <div className="pricing-bands__grid" role="table">
                  <div className="pricing-band pricing-band--head" role="row">
                    <span role="columnheader">Size</span>
                    <span role="columnheader">List price</span>
                    <span role="columnheader">Floor price</span>
                    <span role="columnheader">Site days</span>
                    <span role="columnheader">Thin margin</span>
                    <span role="columnheader">Flags</span>
                    <span role="columnheader">Active</span>
                    {canEdit ? <span role="columnheader"><span className="sr-only">Save</span></span> : null}
                  </div>
                  {bands.map((band) => <PricingBandRow key={band.id} band={band} canEdit={canEdit} />)}
                </div>
              </section>
            ))}
          </AdminPanel>
        ))
      ) : (
        <AdminEmptyState title="No price bands to show" description="Either none are loaded yet, or your session cannot read cost data. Sign out and sign in again with your two-factor code; if it stays empty, ask the operations session to check the bands." />
      )}

      <AdminPanel title="Pricing rules">
        <div className="pricing-rules" role="table">
          <div className="pricing-rule pricing-rule--head" role="row">
            <span role="columnheader">Rule</span>
            <span role="columnheader">Value</span>
            <span role="columnheader">Unit</span>
            <span role="columnheader">Note</span>
            <span role="columnheader"><span className="sr-only">Save</span></span>
          </div>
          {rules.map((rule) => <PricingRuleRow key={rule.key} rule={rule} canEdit={canEdit} />)}
        </div>
      </AdminPanel>
      <p className="admin-help-text">Every change is saved with the time and who made it in the audit log.</p>
    </div>
  );
}
