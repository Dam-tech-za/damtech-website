import Link from "next/link";
import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/require-admin";
import {
  AdminActionForm,
  AdminButton,
  AdminEmptyState,
  AdminErrorState,
  AdminInfoBanner,
  AdminPageHeader,
  AdminStatusBadge,
  AdminSubmitButton,
} from "@/components/admin/ui";
import { formatOpsDate, formatOpsMoney } from "@/components/admin/operations/ops-format";
import { isAutoSendEnabled, loadApprovals, type ApprovalRow } from "@/lib/ops-pricing/store";
import { REQUEST_FLAGS } from "@/lib/ops-pricing/pipeline-core";
import { FLAG_LABELS } from "@/lib/ops-pricing/authority";
import { decideApprovalAction, priceRfqAction, runPipelineAction } from "./actions";

export const metadata: Metadata = { title: "Approvals" };

const PRODUCT: Record<string, string> = {
  pvc: "PVC liner",
  torch_on: "Torch-on",
  hdpe: "HDPE liner",
  ringbeam: "Ring beam",
  reservoir: "Reservoir",
};

function ApprovalCard({ item }: { item: ApprovalRow }) {
  const findings = (item.run?.review?.findings ?? []).filter((f) => f.severity === "error" || f.severity === "discrepancy");
  return (
    <article className="ops-approval">
      <header className="ops-approval__head">
        <div>
          <p className="ops-approval__product">{PRODUCT[item.run?.engine ?? ""] ?? item.run?.engine ?? "Quote"}</p>
          <h2 className="ops-approval__title">
            {item.quote?.quote_number ? (
              <Link href={`/admin/quotes/${item.quote_id}/`}>{item.quote.quote_number}</Link>
            ) : (
              "Draft quote"
            )}
            {item.quote?.title ? <span> · {item.quote.title}</span> : null}
          </h2>
        </div>
        <p className="ops-approval__total">{item.total_incl_vat !== null ? formatOpsMoney(item.total_incl_vat) : "—"}</p>
      </header>
      <dl className="ops-approval__facts">
        <div><dt>GP</dt><dd>{item.gp_pct !== null ? `${item.gp_pct}%` : "—"}</dd></div>
        <div><dt>GP per site day</dt><dd>{item.gp_per_site_day !== null ? formatOpsMoney(item.gp_per_site_day) : "—"}</dd></div>
        <div><dt>Distance</dt><dd>{item.distance_km !== null ? `${item.distance_km} km` : "—"}</dd></div>
        <div><dt>Review</dt><dd>{item.run?.review?.verdict ?? "—"}</dd></div>
      </dl>
      <section className="ops-approval__why" aria-label="Why it needs you">
        <h3>Why it needs you</h3>
        <ul>{item.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
      </section>
      {findings.length ? (
        <section className="ops-approval__findings" aria-label="Review findings">
          <h3>Review findings</h3>
          <ul>{findings.map((f) => <li key={f.check + f.message}>{f.message}</li>)}</ul>
        </section>
      ) : null}
      <div className="ops-approval__actions">
        <AdminActionForm action={decideApprovalAction} className="ops-approval__form">
          <input type="hidden" name="id" value={item.id} />
          <input type="hidden" name="decision" value="approve" />
          <AdminSubmitButton>Approve</AdminSubmitButton>
        </AdminActionForm>
        {item.quote_id ? (
          <AdminButton href={`/admin/quotes/${item.quote_id}/`} variant="secondary">Edit</AdminButton>
        ) : null}
        <AdminActionForm action={decideApprovalAction} className="ops-approval__form ops-approval__reject">
          <input type="hidden" name="id" value={item.id} />
          <input type="hidden" name="decision" value="reject" />
          <label className="sr-only" htmlFor={`reject-${item.id}`}>Reason</label>
          <input id={`reject-${item.id}`} name="note" className="admin-input" placeholder="Reason for rejecting" />
          <AdminSubmitButton variant="secondary">Reject</AdminSubmitButton>
        </AdminActionForm>
      </div>
      <p className="ops-approval__meta">In the inbox since {formatOpsDate(item.created_at)} · {item.run?.parameter_version ?? ""}</p>
    </article>
  );
}

export default async function ApprovalsPage() {
  await requireAdmin({ permission: "approveQuotes" });
  let pending: ApprovalRow[] = [];
  let decided: ApprovalRow[] = [];
  let autoSend = false;
  try {
    [pending, decided, autoSend] = await Promise.all([loadApprovals("pending"), loadApprovals("decided"), isAutoSendEnabled()]);
  } catch (error) {
    return <AdminErrorState title="Could not load the approval inbox" message={error instanceof Error ? error.message : "Try again."} />;
  }
  return (
    <div className="admin-stack--page">
      <AdminPageHeader
        title="Approvals"
        description="Quotes the system priced and reviewed that need a full-access admin before they go to the customer."
        secondaryAction={{ href: "/admin/settings/automation/", label: "Automation rules", variant: "secondary" }}
      />
      <AdminInfoBanner tone={autoSend ? "warning" : "info"}>
        {autoSend
          ? "Auto-send is ON: quotes that pass every rule are sent without coming here."
          : "Auto-send is OFF: every quote comes here. Approving records your decision; sending from here is switched on in the next step."}
      </AdminInfoBanner>
      {pending.length ? (
        <div className="ops-approvals">{pending.map((item) => <ApprovalCard key={item.id} item={item} />)}</div>
      ) : (
        <AdminEmptyState title="Nothing waiting" description="New quotes appear here once the system has priced and reviewed an enquiry." />
      )}
      <details className="admin-panel ops-collapse" open={!pending.length}>
        <summary>Price a website enquiry</summary>
        <AdminActionForm action={priceRfqAction} className="ops-price-form">
          <label className="admin-field">
            <span>Enquiry number</span>
            <input name="rfq" className="admin-input" required placeholder="RFQ-…" />
          </label>
          <label className="admin-field">
            <span>One-way distance to site (km)</span>
            <input name="one_way_km" className="admin-input" inputMode="decimal" />
          </label>
          <label className="admin-field">
            <span>Reservoir capacity (kL), if the enquiry has none</span>
            <input name="capacity_kl" className="admin-input" inputMode="decimal" />
          </label>
          <label className="admin-field">
            <span>Price the customer saw, incl. VAT (optional)</span>
            <input name="customer_price" className="admin-input" inputMode="decimal" />
          </label>
          <label className="admin-field">
            <span>Other calculator values (optional JSON)</span>
            <input name="extra" className="admin-input" placeholder='{"thickness_mm": 1.5, "installed": true}' />
          </label>
          <fieldset className="ops-price-form__flags">
            <legend>Applies to this enquiry</legend>
            {REQUEST_FLAGS.map((flag) => (
              <label key={flag}><input type="checkbox" name="flags" value={flag} /> {(FLAG_LABELS[flag] ?? flag).replace(/^./, (c) => c.toUpperCase())}</label>
            ))}
          </fieldset>
          <AdminSubmitButton pendingLabel="Pricing…">Price and review</AdminSubmitButton>
        </AdminActionForm>
        <p className="admin-empty__hint">If something is missing, it says what. Nothing is sent and nothing goes to Xero.</p>
      </details>
      <details className="admin-panel ops-collapse">
        <summary>Price an enquiry by hand</summary>
        <AdminActionForm action={runPipelineAction} className="ops-price-form">
          <label className="admin-field">
            <span>Product</span>
            <select name="engine" className="admin-input" defaultValue="reservoir">
              {Object.entries(PRODUCT).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="admin-field">
            <span>Calculator input (JSON, same as the Python calculator)</span>
            <textarea name="input" className="admin-input ops-rule__value" rows={5} required placeholder='{"diameter_m": 6, "rows": 3, "installed": true, "one_way_km": 120}' />
          </label>
          <label className="admin-field">
            <span>What the customer asked (optional)</span>
            <textarea name="request" className="admin-input" rows={2} />
          </label>
          <label className="admin-field">
            <span>Price the customer saw, incl. VAT (optional)</span>
            <input name="customer_price" className="admin-input" inputMode="decimal" />
          </label>
          <label className="admin-field">
            <span>Enquiry ID (optional)</span>
            <input name="rfq_id" className="admin-input" />
          </label>
          <fieldset className="ops-price-form__flags">
            <legend>Applies to this enquiry</legend>
            {REQUEST_FLAGS.map((flag) => (
              <label key={flag}><input type="checkbox" name="flags" value={flag} /> {(FLAG_LABELS[flag] ?? flag).replace(/^./, (c) => c.toUpperCase())}</label>
            ))}
          </fieldset>
          <AdminSubmitButton pendingLabel="Pricing…">Price and review</AdminSubmitButton>
        </AdminActionForm>
      </details>
      {decided.length ? (
        <details className="admin-panel ops-collapse">
          <summary>Decided ({decided.length})</summary>
          <ul className="ops-approvals__decided">
            {decided.map((item) => (
              <li key={item.id}>
                <AdminStatusBadge status={item.status} />
                <span>{item.quote?.quote_number ?? "Draft"} · {item.total_incl_vat !== null ? formatOpsMoney(item.total_incl_vat) : "—"}</span>
                <span>{item.decided_at ? formatOpsDate(item.decided_at) : ""}{item.decision_note ? ` · ${item.decision_note}` : ""}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
