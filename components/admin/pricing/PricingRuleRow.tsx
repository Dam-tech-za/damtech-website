"use client";

import { AdminActionForm, AdminSubmitButton } from "@/components/admin/ui";
import { updateRuleAction } from "@/app/admin/pricing/bands/actions";
import { READ_ONLY_RULES, labelFor, type PricingRule } from "@/lib/pricing/bands";

/** One pricing rule: key, value (editable unless read-only), unit and note. */
export function PricingRuleRow({ rule, canEdit }: { rule: PricingRule; canEdit: boolean }) {
  const lockedText = READ_ONLY_RULES[rule.key];
  const name = labelFor(rule.key);
  const meta = (
    <>
      <span className="pricing-rule__unit">{rule.unit ?? ""}</span>
      <span className="pricing-rule__note">{lockedText ?? rule.note ?? ""}</span>
    </>
  );
  if (!canEdit || lockedText) {
    return (
      <div className="pricing-rule" role="row">
        <span className="pricing-rule__key" title={rule.key}>{name}</span>
        <span className="pricing-rule__value">{Number(rule.value)}</span>
        {meta}
        <span />
      </div>
    );
  }
  return (
    <AdminActionForm action={updateRuleAction} className="pricing-rule">
      <input type="hidden" name="key" value={rule.key} />
      <span className="pricing-rule__key" title={rule.key}>{name}</span>
      <label className="pricing-rule__value">
        <span className="sr-only">{name}</span>
        <input name="value" className="admin-input" inputMode="decimal" defaultValue={String(rule.value)} required />
      </label>
      {meta}
      <AdminSubmitButton variant="secondary">Save</AdminSubmitButton>
    </AdminActionForm>
  );
}
