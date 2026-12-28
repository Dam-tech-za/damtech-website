import Link from "next/link";
import { AdminErrorState, AdminPageHeader } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/auth/require-admin";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import "../sales.css";
import "./traffic.css";

type Row = { day: string | null; page: string | null; views: number };

async function report() {
  try {
    const { data, error } = await createServiceRoleClient().rpc("public_view_report");
    if (!error && Array.isArray(data)) return data as Row[];
  } catch {
    // A service outage must not look like an empty reporting period.
  }
  return null;
}

function Breakdown({ title, rows }: { title: string; rows: Row[] }) {
  const peak = Math.max(1, ...rows.map(row => row.views));
  return (
    <section className="crm-panel">
      <header><h2>{title}</h2><span>Views</span></header>
      <ol className="traffic-list">
        {rows.map(({ day, page, views }) => (
          <li key={day ?? page}>
            <span>{page === "/" ? "Homepage" : page ?? day}</span>
            <b>{views.toLocaleString("en-ZA")}</b>
            <span className="crm-track" aria-hidden><span style={{ width: (100 * views / peak) + "%" }} /></span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export default async function TrafficPage() {
  await requireAdmin({ roles: ["owner"] });
  const rows = await report();
  const days = (rows ?? []).filter(row => row.day).sort((a, b) => b.day!.localeCompare(a.day!));
  const pages = (rows ?? []).filter(row => row.page).sort((a, b) => b.views - a.views);
  const total = days.reduce((sum, row) => sum + row.views, 0);
  return (
    <div className="admin-stack--page dash">
      <Link href="/admin/" prefetch={false}>← Sales pipeline</Link>
      <AdminPageHeader title="Website traffic" />
      {rows === null ? <AdminErrorState title="Traffic report unavailable" message="Please try again later." /> :
        !rows.length ? <p>No public page views recorded in the last 28 days.</p> : (
          <>
            <section className="crm-panel">
              <header><h2>Last 28 days including today</h2><span>South African time</span></header>
              <dl>
                <div><dt>Page views</dt><dd>{total.toLocaleString("en-ZA")}</dd></div>
                <div><dt>Pages viewed</dt><dd>{pages.length}</dd></div>
                <div><dt>Days with views</dt><dd>{days.length}</dd></div>
              </dl>
              <footer>Includes repeat views. Counts visible public pages with JavaScript enabled.
                Only days with recorded views appear. Today is incomplete.</footer>
            </section>
            <div className="traffic-grid">
              <Breakdown title="Most viewed pages" rows={pages.slice(0, 15)} />
              <Breakdown title="Daily totals" rows={days} />
            </div>
          </>
        )}
    </div>
  );
}
