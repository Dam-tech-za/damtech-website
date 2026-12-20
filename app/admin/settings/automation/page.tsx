import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/require-admin";
import {
  AdminActionForm,
  AdminErrorState,
  AdminInfoBanner,
  AdminPageHeader,
  AdminPanel,
  AdminStatusBadge,
  AdminSubmitButton,
} from "@/components/admin/ui";
import { formatOpsDate } from "@/components/admin/operations/ops-format";
import { loadAuthorityRules, loadOpsRules, type OpsRule } from "@/lib/ops-pricing/store";
import type { AuthorityRule } from "@/lib/ops-pricing/authority";
import { FLAG_LABELS } from "@/lib/ops-pricing/authority";
import { saveRuleAction, setAutoSendAction, toggleAuthorityRuleAction } from "../../operations/approvals/actions";

export const metadata: Metadata = { title: "Automation" };

function describeConditions(rule: AuthorityRule): string {
  const c = rule.conditions ?? {};
  const parts: string[] = [];
  if (c.any?.length) parts.push(`any of: ${c.any.map((f) => FLAG_LABELS[f] ?? f).join("; ")}`);
  if (c.all?.length) parts.push(`all of: ${c.all.map((f) => FLAG_LABELS[f] ?? f).join("; ")}`);
  if (c.max_total_incl_vat !== undefined) parts.push(`total up to R${c.max_total_incl_vat.toLocaleString("en-ZA")} incl. VAT`);
  if (c.max_one_way_km !== undefined) {
    parts.push(
      `site within ${c.max_one_way_km} km` +
        (c.or_min_gp_per_site_day !== undefined ? ` (or GP per site day at least R${c.or_min_gp_per_site_day.toLocaleString("en-ZA")})` : ""),
    );
  }
  return parts.length ? parts.join(" · ") : "everything else";
}

export default async function AutomationSettingsPage() {
  const admin = await requireAdmin({ permission: "approveQuotes" });
  const isOwner = admin.profile.role === "owner";
  let rules: OpsRule[] = [];
  let authority: AuthorityRule[] = [];
  try {
    [rules, authority] = await Promise.all([loadOpsRules(), loadAuthorityRules()]);
  } catch (error) {
    return <AdminErrorState title="Could not load the automation settings" message={error instanceof Error ? error.message : "Try again."} />;
  }
  const autoSend = rules.find((r) => r.key === "auto_send_enabled")?.value === true;
  const editable = rules.filter((r) => r.key !== "auto_send_enabled");

  return (
    <div className="admin-stack--page">
      <AdminPageHeader
        title="Automation"
        description="The rules the system follows when it prices, reviews and routes a quote. Every change is versioned and logged."
        secondaryAction={{ href: "/admin/operations/approvals/", label: "Approval inbox", variant: "secondary" }}
      />

      <AdminPanel
        title="Auto-send"
        description="One switch for the whole system. While it is off, every quote waits in the approval inbox for André or Anro."
      >
        <p className="ops-killswitch">
          <AdminStatusBadge status={autoSend ? "active" : "inactive"} label={autoSend ? "ON" : "OFF"} />
          <span>{autoSend ? "Quotes that pass an auto-send rule are emailed without a person." : "Nothing is sent without a person approving it."}</span>
        </p>
        {isOwner ? (
          <AdminActionForm
            action={setAutoSendAction}
            confirmMessage={autoSend ? "Switch auto-send OFF? Every quote will wait for approval." : "Switch auto-send ON? Quotes that pass an auto-send rule will be emailed to customers without approval."}
          >
            <input type="hidden" name="auto_send" value={autoSend ? "off" : "on"} />
            <AdminSubmitButton variant={autoSend ? "danger" : "secondary"}>{autoSend ? "Switch off" : "Switch on"}</AdminSubmitButton>
          </AdminActionForm>
        ) : (
          <p className="admin-empty__hint">Only the owner can change this switch.</p>
        )}
      </AdminPanel>

      <AdminPanel title="Who approves what" description="Checked from top to bottom; the first rule that fits decides. A switched-off rule is skipped.">
        <ol className="ops-authority">
          {authority.map((rule) => (
            <li key={rule.id} className={rule.enabled ? "" : "ops-authority__off"}>
              <div>
                <p className="ops-authority__name">
                  <strong>{rule.name}</strong>{" "}
                  <AdminStatusBadge status={rule.action === "auto_send" ? "active" : "pending"} label={rule.action === "auto_send" ? "Auto-send" : "Inbox"} />
                </p>
                <p className="ops-authority__when">
                  {rule.product ? `${rule.product.replaceAll(",", ", ")}: ` : "Any product: "}
                  {describeConditions(rule)}
                </p>
              </div>
              <AdminActionForm action={toggleAuthorityRuleAction}>
                <input type="hidden" name="id" value={rule.id} />
                <input type="hidden" name="enabled" value={rule.enabled ? "false" : "true"} />
                <AdminSubmitButton variant="outline">{rule.enabled ? "Switch off" : "Switch on"}</AdminSubmitButton>
              </AdminActionForm>
            </li>
          ))}
        </ol>
      </AdminPanel>

      <AdminPanel title="Rules" description="Edit the value and save. The previous version stays in the history.">
        <AdminInfoBanner tone="muted">Pricing rates are not here: they live in the approved parameter versions and change only with André’s approval.</AdminInfoBanner>
        <div className="ops-rules">
          {editable.map((rule) => (
            <details key={rule.key} className="ops-rule">
              <summary>
                <strong>{rule.key.replaceAll("_", " ")}</strong>
                <span>v{rule.version} · {formatOpsDate(rule.changed_at)}{rule.note ? ` · ${rule.note}` : ""}</span>
              </summary>
              <AdminActionForm action={saveRuleAction}>
                <input type="hidden" name="key" value={rule.key} />
                <label className="admin-field">
                  <span>Value</span>
                  <textarea name="value" className="admin-input ops-rule__value" rows={6} defaultValue={JSON.stringify(rule.value, null, 2)} />
                </label>
                <label className="admin-field">
                  <span>Why the change</span>
                  <input name="note" className="admin-input" placeholder="e.g. André, 2 Dec 2026" />
                </label>
                <AdminSubmitButton>Save</AdminSubmitButton>
              </AdminActionForm>
            </details>
          ))}
        </div>
      </AdminPanel>
    </div>
  );
}
