import Link from "next/link";
import { AdminStatusBadge } from "@/components/admin/ui";
import {
  GP_TARGET_PCT,
  MIN_SURPLUS_PER_SITE_DAY_CENTS,
  formatRandCents,
  groupByCustomer,
  type GpBand,
  type JobProfitRow,
  type JobRates,
} from "@/lib/operations/job-profit";

const BAND_CLASS: Record<GpBand, string> = { red: "job-profit__gp--red", amber: "job-profit__gp--amber", ok: "job-profit__gp--ok" };

function Gp({ pct, band }: { pct: number | null; band: GpBand | null }) {
  if (pct === null) return <span>—</span>;
  return <span className={band ? BAND_CLASS[band] : undefined}>{pct.toFixed(1)}%</span>;
}

const money = (cents: number | null) => (cents === null ? "—" : formatRandCents(cents));

function Row({ r }: { r: JobProfitRow }) {
  return (
    <tr>
      <td>
        <Link href={`/admin/operations/projects/${r.projectId}/`}>{r.quoteNumbers.join(" + ") || "No quote"}</Link>
        <div className="job-profit__title">{r.title}</div>
        <div className="job-profit__flags">
          {r.provisional ? <AdminStatusBadge status="ops-warn" label="Provisional" /> : <AdminStatusBadge status="ops-good" label="Final" />}
          {r.costsMissing ? <AdminStatusBadge status="ops-bad" label="Costs missing" /> : null}
        </div>
      </td>
      <td>{formatRandCents(r.invoicedExVatCents)}</td>
      <td>{formatRandCents(r.costCents)}</td>
      <td>{formatRandCents(r.gpCents)}</td>
      <td><Gp pct={r.gpPct} band={r.gpBand} /></td>
      <td>{r.crewDays || "—"}</td>
      <td>{money(r.crewDays ? r.labourCents : null)}</td>
      <td>{money(r.crewDays ? r.overheadCents : null)}</td>
      <td>{money(r.crewDays ? r.surplusCents : null)}</td>
      <td>
        {r.surplusPerSiteDayCents === null ? "—" : (
          <span className={r.belowSiteDayMinimum ? "job-profit__gp--red" : undefined}>{formatRandCents(r.surplusPerSiteDayCents)}</span>
        )}
        {r.largeJob ? <div className="job-profit__note">Large job: min. {formatRandCents(MIN_SURPLUS_PER_SITE_DAY_CENTS)}/day</div> : null}
      </td>
    </tr>
  );
}

/** Read-only job profit table: provisional GP per project. Never writes to Xero. */
export function JobProfitTable({ rows, rates }: { rows: JobProfitRow[]; rates: JobRates | null }) {
  const groups = groupByCustomer(rows);
  return (
    <>
      <p className="ops-table__meta">
        <strong>PROVISIONAL</strong> until a project is completed and every supplier cost is in. Invoiced ex VAT = linked Xero invoices ÷ 1.15;
        costs = supplier orders and subcontracts (cancelled left out). GP target {GP_TARGET_PCT.low}–{GP_TARGET_PCT.high}%: amber below{" "}
        {GP_TARGET_PCT.low}%, red below {GP_TARGET_PCT.red}%.{" "}
        {rates
          ? `Labour ${formatRandCents(rates.labourPerCrewDayCents)} per crew day, overhead ${formatRandCents(rates.overheadPerSiteDayCents)} per site day (company settings).`
          : "Labour and overhead rates are not set in company settings yet, so labour, overhead and surplus are not shown."}
      </p>
      <div className="admin-table-shell job-profit">
        <table className="admin-table">
          <thead>
            <tr>
              <th scope="col">Project</th>
              <th scope="col">Invoiced ex VAT</th>
              <th scope="col">Costs ex VAT</th>
              <th scope="col">GP</th>
              <th scope="col">GP %</th>
              <th scope="col">Crew days</th>
              <th scope="col">Labour</th>
              <th scope="col">Overhead</th>
              <th scope="col">Surplus</th>
              <th scope="col">Surplus / site day</th>
            </tr>
          </thead>
          {groups.map((g) => (
            <tbody key={g.customer}>
              <tr className="job-profit__customer"><th scope="rowgroup" colSpan={10}>{g.customer || "No customer"}</th></tr>
              {g.rows.map((r) => <Row key={r.projectId} r={r} />)}
              {g.total ? (
                <tr className="job-profit__total">
                  <th scope="row">Customer total</th>
                  <td>{formatRandCents(g.total.invoicedExVatCents)}</td>
                  <td>{formatRandCents(g.total.costCents)}</td>
                  <td>{formatRandCents(g.total.gpCents)}</td>
                  <td><Gp pct={g.total.gpPct} band={g.total.gpBand} /></td>
                  <td colSpan={5} />
                </tr>
              ) : null}
            </tbody>
          ))}
        </table>
      </div>
    </>
  );
}
