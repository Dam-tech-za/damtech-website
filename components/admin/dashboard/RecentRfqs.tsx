import Link from "next/link";
import type { DashboardRecentRfq } from "@/lib/admin/dashboard/types";
import {
  AdminButton,
  AdminPanel,
  AdminTable,
  AdminTableActions,
} from "@/components/admin/ui";
import { DashboardEmptyState } from "./DashboardEmptyState";

type RecentRfqsProps = {
  rows: DashboardRecentRfq[];
};

function formatSubmitted(iso: string): string {
  return new Date(iso).toLocaleString("en-ZA", {
    timeZone: "Africa/Johannesburg",
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function RecentRfqs({ rows }: RecentRfqsProps) {
  return (
    <AdminPanel
      title="Latest enquiries"
      actions={
        <AdminButton href="/admin/rfqs/" variant="link" size="sm">
          All enquiries
        </AdminButton>
      }
    >
      {rows.length === 0 ? (
        <DashboardEmptyState
          title="No enquiries yet."
          actionHref="/quote/"
          actionLabel="View public quote form"
        />
      ) : (
        <>
          <AdminTable caption="Latest enquiries">
            <thead>
              <tr>
                <th>Number</th>
                <th>Customer</th>
                <th>Service</th>
                <th>Location</th>
                <th>Status</th>
                <th>Xero quote</th>
                <th>Submitted</th>
                <th className="admin-table__actions-col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <Link href={`/admin/rfqs/${row.id}/`}>{row.rfqNumber}</Link>
                  </td>
                  <td>{row.customer}</td>
                  <td>{row.service}</td>
                  <td>{row.location}</td>
                  <td>
                    <span className={`admin-status admin-status--${row.status.replaceAll("_", " ")}`}>
                      {row.status.replaceAll("_", " ")}
                    </span>
                  </td>
                  <td>{row.xeroQuote ? [row.xeroQuote, row.xeroStatus].filter(Boolean).join(" · ") : "—"}</td>
                  <td>{formatSubmitted(row.submittedAt)}</td>
                  <td className="admin-table__actions-col">
                    <AdminTableActions>
                      <AdminButton
                        href={`/admin/rfqs/${row.id}/`}
                        size="sm"
                        variant="outline"
                        className="admin-btn--table"
                      >
                        Open
                      </AdminButton>
                    </AdminTableActions>
                  </td>
                </tr>
              ))}
            </tbody>
          </AdminTable>

          <ul className="dash-rfq-cards" aria-label="Latest enquiries">
            {rows.map((row) => (
              <li key={`card-${row.id}`} className="dash-rfq-card">
                <div className="dash-rfq-card__top">
                  <Link href={`/admin/rfqs/${row.id}/`}>{row.rfqNumber}</Link>
                  <span className={`admin-status admin-status--${row.status.replaceAll("_", " ")}`}>
                    {row.status.replaceAll("_", " ")}
                  </span>
                </div>
                <p>{row.customer}</p>
                {row.xeroQuote && <p>Xero · {[row.xeroQuote, row.xeroStatus].filter(Boolean).join(" · ")}</p>}
                <p className="dash-rfq-card__meta">
                  {row.service} · {row.location}
                </p>
                <p className="dash-rfq-card__meta">
                  {formatSubmitted(row.submittedAt)}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </AdminPanel>
  );
}
