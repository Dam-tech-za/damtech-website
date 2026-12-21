import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/require-admin";
import { canPerform } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { AdminEmptyState, AdminErrorState, AdminInfoBanner, AdminPageHeader, AdminPanel } from "@/components/admin/ui";
import { ReservoirAnchorRow } from "@/components/admin/pricing/ReservoirAnchorRow";
import { PricingRuleRow } from "@/components/admin/pricing/PricingRuleRow";
import type { PricingRule } from "@/lib/pricing/bands";
import {
  DIAMETERS,
  HEIGHTS,
  flagLabel,
  flagList,
  shortCostLabel,
  gridIsStale,
  parseCalcInput,
  priceFromGrid,
  OVERRIDE_PREFIX,
  parseOverrides,
  priceDifference,
  quoteAsGridRow,
  unconfirmedAnchors,
  type CalcRules,
  type CostAnchor,
  type GridRow,
} from "@/lib/pricing/reservoir-grid";

export const metadata: Metadata = { title: "Reservoir calculator" };

const money = (n: number) => `R ${Number(n).toLocaleString("en-ZA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const qty = (n: number) => Number(n).toLocaleString("en-ZA", { maximumFractionDigits: 3 });
const when = (t: string) => new Date(t).toLocaleString("en-ZA", { timeZone: "Africa/Johannesburg", dateStyle: "medium", timeStyle: "short" });

export default async function ReservoirCalculatorPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const admin = await requireAdmin({ roles: ["owner"] });
  const canEdit = canPerform(admin.profile.role, "managePricing");
  const query = await searchParams;
  const input = parseCalcInput(query);
  const db = await createClient();

  const [anchorsRes, rulesRes, gridTimesRes, rowRes, reservoirRulesRes] = await Promise.all([
    db.from("reservoir_cost_anchors").select("*").order("key"),
    db.from("pricing_rules").select("key, value").in("key", ["crew_travel_per_return_km", "far_site_km", "site_day_rate"]),
    db.from("reservoir_price_grid").select("computed_at").order("computed_at", { ascending: true }).limit(1),
    input
      ? db.from("reservoir_price_grid").select("*").eq("diameter_m", input.diameter_m).eq("rows", input.rows).eq("installed", input.installed).eq("roof", input.roof).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    // Reservoir-only rules (e.g. reservoir_gp_pct, reservoir_round_to): editing one re-prices the grid in the database.
    db.from("pricing_rules").select("*").like("key", "reservoir\\_%").order("key"),
  ]);
  const reads = { anchors: anchorsRes, travelRules: rulesRes, gridTimes: gridTimesRes, selectedPrice: rowRes, reservoirRules: reservoirRulesRes };
  const failed = Object.entries(reads).filter(([, result]) => result.error).map(([name]) => name);
  if (failed.length) {
    console.error("[reservoir-calculator] failed reads", failed);
    return <AdminErrorState title="Could not load the reservoir calculator" message="Try again. If it keeps failing, check that your role may view internal costs." />;
  }
  const anchors = (anchorsRes.data ?? []) as CostAnchor[];
  const reservoirRules = (reservoirRulesRes.data ?? []) as PricingRule[];
  const ruleMap = Object.fromEntries((rulesRes.data ?? []).map((r) => [r.key, Number(r.value)]));
  const missingRules = ["crew_travel_per_return_km", "far_site_km", "site_day_rate"].filter((k) => !Number.isFinite(ruleMap[k]));
  const rules = ruleMap as CalcRules;
  const oldestGrid = (gridTimesRes.data ?? []).map((r) => r.computed_at as string);
  const stale = gridIsStale(anchors.map((a) => a.updated_at), oldestGrid);
  const row = rowRes.data as GridRow | null;
  const result = row && input && !missingRules.length ? priceFromGrid(row, input, rules) : null;
  const flags = row ? flagList(row.flags) : [];
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Johannesburg" });
  const unconfirmed = unconfirmedAnchors(anchors, row?.anchors_version);

  // "What if": priced on request with reservoir_quote() at the changed costs; nothing is saved.
  const overrides = parseOverrides(query, anchors);
  let whatIf: ReturnType<typeof priceFromGrid> | null = null;
  let whatIfError: string | null = null;
  if (row && input && result && Object.keys(overrides).length) {
    const { data, error } = await createServiceRoleClient().rpc("reservoir_quote", {
      p_diameter: input.diameter_m,
      p_rows: input.rows,
      p_installed: input.installed,
      p_roof: input.roof,
      p_overrides: overrides,
    });
    if (error || !data || typeof data !== "object") whatIfError = "Could not price the preview. Try again.";
    else whatIf = priceFromGrid(quoteAsGridRow(data as Record<string, unknown>, row), input, rules);
  }
  const diff = result && whatIf ? priceDifference(result.total_incl_vat, whatIf.total_incl_vat) : null;
  const sel = input ?? { diameter_m: 6, rows: 3, installed: true, roof: false, one_way_km: 0 };

  return (
    <div className="admin-stack--page">
      <AdminPageHeader
        title="Reservoir calculator"
        description="Corrugated reservoir prices from the price grid the operations session computes from supplier costs. Installed prices add transport from the yard."
        secondaryAction={{ href: "/admin/pricing/", label: "Pricing", variant: "secondary" }}
      />
      {stale ? <AdminInfoBanner tone="warning">Prices out of date: ask the operations session to recompute</AdminInfoBanner> : null}
      {unconfirmed.length ? (
        <AdminInfoBanner tone="warning">
          <span className="reservoir-calc__badge">Placeholder prices</span>{" "}
          {`Not yet confirmed by a supplier quote: ${unconfirmed.join(", ")}. Prices that use them may change.`}
        </AdminInfoBanner>
      ) : null}
      {missingRules.length ? <AdminInfoBanner tone="warning">{`Pricing rules missing: ${missingRules.join(", ")}.`}</AdminInfoBanner> : null}

      <AdminPanel title="Price a reservoir">
        <form method="get" className="reservoir-calc">
          <label className="admin-field">
            <span>Diameter</span>
            <select name="d" className="admin-input" defaultValue={String(sel.diameter_m)}>
              {DIAMETERS.map((d) => <option key={d} value={String(d)}>{d.toFixed(1)} m</option>)}
            </select>
          </label>
          <label className="admin-field">
            <span>Height</span>
            <select name="rows" className="admin-input" defaultValue={String(sel.rows)}>
              {HEIGHTS.map((h) => <option key={h.rows} value={String(h.rows)}>{h.height_m} m ({h.rows} rows)</option>)}
            </select>
          </label>
          <fieldset className="reservoir-calc__choice">
            <legend>Supply</legend>
            <label><input type="radio" name="type" value="kit" defaultChecked={!sel.installed} /> Kit</label>
            <label><input type="radio" name="type" value="installed" defaultChecked={sel.installed} /> Installed</label>
          </fieldset>
          <fieldset className="reservoir-calc__choice">
            <legend>Roof</legend>
            <label><input type="radio" name="roof" value="no" defaultChecked={!sel.roof} /> No</label>
            <label><input type="radio" name="roof" value="yes" defaultChecked={sel.roof} /> Yes</label>
          </fieldset>
          <label className="admin-field">
            <span>One-way km (installed only)</span>
            <input name="km" className="admin-input" inputMode="decimal" defaultValue={sel.one_way_km ? String(sel.one_way_km) : ""} />
          </label>
          <button type="submit" className="admin-btn admin-btn--primary">Show price</button>
        </form>
      </AdminPanel>

      {input && !row ? (
        <AdminEmptyState title="No price for this size yet" description="The price grid has no row for this diameter, height, supply and roof. Ask the operations session to compute it." />
      ) : null}

      {row && result ? (
        <AdminPanel title={`${Number(row.diameter_m).toFixed(1)} m × ${Number(row.height_m)} m · ${row.installed ? "Installed" : "Kit"} · ${row.roof ? "with roof" : "no roof"}`}>
          <p className="admin-help-text">
            {row.capacity_kl !== null ? `${qty(row.capacity_kl)} kL` : ""}
            {row.installed && row.site_days !== null ? ` · ${qty(row.site_days)} site days` : ""}
            {row.installed && row.crew !== null ? ` · crew of ${row.crew}` : ""}
          </p>
          <div className="admin-table-shell">
            <table className="admin-table reservoir-calc__lines">
              <thead>
                <tr><th scope="col">Description</th><th scope="col">Qty</th><th scope="col">Unit price</th><th scope="col">Amount</th></tr>
              </thead>
              <tbody>
                {result.lines.map((l, i) => (
                  <tr key={`${i}-${l.description}`}>
                    <td>{l.description}</td>
                    <td>{qty(l.quantity)}</td>
                    <td>{money(l.unit_price)}</td>
                    <td>{money(l.line_amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr><th scope="row" colSpan={3}>Total excl. VAT</th><td>{money(result.total_excl_vat)}</td></tr>
                <tr><th scope="row" colSpan={3}>VAT 15%</th><td>{money(result.vat)}</td></tr>
                <tr><th scope="row" colSpan={3}>Total incl. VAT</th><td><strong>{money(result.total_incl_vat)}</strong></td></tr>
              </tfoot>
            </table>
          </div>
          {result.notes.length ? <ul className="reservoir-calc__notes">{result.notes.map((n) => <li key={n}>{n}</li>)}</ul> : null}
          {result.grid_total_mismatch ? (
            <AdminInfoBanner tone="warning">The stored lines do not add up to the grid total for this row. Ask the operations session to check it.</AdminInfoBanner>
          ) : null}
          <dl className="reservoir-calc__facts">
            <div><dt>GP</dt><dd>{row.gp_pct !== null ? `${qty(row.gp_pct)}%` : "—"}</dd></div>
            <div title={row.anchors_version}><dt>Priced on costs of</dt><dd>{when(row.computed_at)}</dd></div>
          </dl>
          {flags.length ? (
            <ul className="reservoir-calc__flags" aria-label="Checks">
              {[...new Set(flags.map(flagLabel))].map((f) => <li key={f}>{f}</li>)}
            </ul>
          ) : null}
        </AdminPanel>
      ) : null}

      {row && result ? (
        <details className="admin-panel reservoir-whatif-panel" open={Object.keys(overrides).length > 0}>
          <summary>What if the costs change?</summary>
          <p className="admin-help-text">Try different supplier costs to see this reservoir&apos;s price. Not saved — preview only.</p>
          <form method="get" className="reservoir-whatif">
            <input type="hidden" name="d" value={String(sel.diameter_m)} />
            <input type="hidden" name="rows" value={String(sel.rows)} />
            <input type="hidden" name="type" value={sel.installed ? "installed" : "kit"} />
            <input type="hidden" name="roof" value={sel.roof ? "yes" : "no"} />
            {sel.one_way_km ? <input type="hidden" name="km" value={String(sel.one_way_km)} /> : null}
            <div className="reservoir-whatif__fields">
              {anchors.map((a) => (
                <label key={a.key} title={a.label} className={`reservoir-whatif__field${overrides[a.key] !== undefined ? " reservoir-whatif__changed" : ""}`}>
                  <span className="reservoir-whatif__name">{shortCostLabel(a.label)}</span>
                  <span className="reservoir-whatif__unit">{a.unit}</span>
                  <input
                    name={`${OVERRIDE_PREFIX}${a.key}`}
                    className="admin-input"
                    inputMode="decimal"
                    defaultValue={String(overrides[a.key] ?? a.cost)}
                  />
                </label>
              ))}
            </div>
            <div className="reservoir-whatif__actions">
              <button type="submit" className="admin-btn admin-btn--primary">Preview price</button>
              <a className="admin-btn admin-btn--secondary" href={`?d=${sel.diameter_m}&rows=${sel.rows}&type=${sel.installed ? "installed" : "kit"}&roof=${sel.roof ? "yes" : "no"}${sel.one_way_km ? `&km=${sel.one_way_km}` : ""}`}>Reset to current costs</a>
            </div>
          </form>
          {whatIfError ? <p className="admin-action-message admin-action-message--error" role="alert">{whatIfError}</p> : null}
          {whatIf && diff ? (
            <div className="reservoir-whatif__result">
              <p className="reservoir-whatif__label">Not saved — preview only</p>
              <dl className="reservoir-calc__facts">
                <div><dt>Stored price incl. VAT</dt><dd>{money(result.total_incl_vat)}</dd></div>
                <div><dt>What-if price incl. VAT</dt><dd>{money(whatIf.total_incl_vat)}</dd></div>
                <div><dt>Difference</dt><dd>{`${diff.rand >= 0 ? "+" : "−"}${money(Math.abs(diff.rand))}${diff.pct !== null ? ` (${diff.pct >= 0 ? "+" : "−"}${Math.abs(diff.pct)}%)` : ""}`}</dd></div>
              </dl>
              <div className="admin-table-shell">
                <table className="admin-table reservoir-calc__lines">
                  <thead>
                    <tr><th scope="col">Description</th><th scope="col">Qty</th><th scope="col">Unit price</th><th scope="col">Amount</th></tr>
                  </thead>
                  <tbody>
                    {whatIf.lines.map((l, i) => (
                      <tr key={`${i}-${l.description}`}>
                        <td>{l.description}</td>
                        <td>{qty(l.quantity)}</td>
                        <td>{money(l.unit_price)}</td>
                        <td>{money(l.line_amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr><th scope="row" colSpan={3}>Total excl. VAT</th><td>{money(whatIf.total_excl_vat)}</td></tr>
                    <tr><th scope="row" colSpan={3}>VAT 15%</th><td>{money(whatIf.vat)}</td></tr>
                    <tr><th scope="row" colSpan={3}>Total incl. VAT</th><td><strong>{money(whatIf.total_incl_vat)}</strong></td></tr>
                  </tfoot>
                </table>
              </div>
            </div>
          ) : null}
        </details>
      ) : null}

      <AdminPanel title="Supplier costs" description="The costs reservoir prices are built from. Saving a cost re-prices every size straight away.">
        {anchors.length ? (
          <div className="reservoir-anchors">
            {anchors.map((a) => <ReservoirAnchorRow key={a.key} anchor={a} canEdit={canEdit} today={today} />)}
          </div>
        ) : (
          <AdminEmptyState title="No supplier costs to show" description="Either none are loaded yet, or your session cannot read cost data. Sign out and sign in again with your two-factor code; if it stays empty, ask the operations session to check." />
        )}
      </AdminPanel>

      {reservoirRules.length ? (
        <AdminPanel title="Reservoir pricing rules" description="Saving a rule re-prices every size straight away.">
          <div className="pricing-rules" role="table">
            <div className="pricing-rule pricing-rule--head" role="row">
              <span role="columnheader">Rule</span>
              <span role="columnheader">Value</span>
              <span role="columnheader">Unit</span>
              <span role="columnheader">Note</span>
              <span role="columnheader"><span className="sr-only">Save</span></span>
            </div>
            {reservoirRules.map((rule) => <PricingRuleRow key={rule.key} rule={rule} canEdit={canEdit} />)}
          </div>
        </AdminPanel>
      ) : null}
    </div>
  );
}
