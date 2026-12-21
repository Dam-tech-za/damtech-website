import Link from "next/link";
import { requireAdmin } from "@/lib/auth/require-admin";
import { canPerform } from "@/lib/auth/permissions";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { loadLatestFinancials } from "@/lib/operations/financials-store";
import { completeRows } from "@/lib/admin/dashboard/complete-rows";

const money = new Intl.NumberFormat("en-ZA", { style: "currency", currency: "ZAR" });
const date = new Intl.DateTimeFormat("en-ZA", {
  timeZone: "Africa/Johannesburg", day: "numeric", month: "short", year: "numeric",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

function stamp(value: string | null) {
  return value ? date.format(new Date(value)) + " SAST" : "Unavailable";
}

/** Read stored reports only. Never call the Xero bridge when loading a dashboard. */
export async function OverviewAccounting() {
  const admin = await requireAdmin();
  if (!canPerform(admin.profile.role, "viewFinancials")) return null;
  const db = createServiceRoleClient();
  const [reports, receipts, sync] = await Promise.all([
    loadLatestFinancials(db).catch(() => null),
    completeRows<{ id: string; amount_paid: number | null }>((from, to) =>
      db.from("ops_xero_invoice_links").select("id,amount_paid", { count: "exact" })
        .in("xero_status", ["PAID", "AUTHORISED"]).order("id").range(from, to)
    ).catch(() => null),
    db.from("ops_sync_runs").select("finished_at").eq("kind", "xero_projects")
      .eq("status", "ok").not("finished_at", "is", null)
      .order("finished_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const snapshot = reports?.state === "ready" ? reports.snapshot : null;
  const debt = snapshot?.debtors;
  const received = receipts?.data.every(row => row.amount_paid != null && Number.isFinite(Number(row.amount_paid)))
    ? receipts.data.reduce((sum, row) => sum + Math.round(Number(row.amount_paid) * 100), 0) / 100 : null;

  return (
    <section className="crm-panel crm-insights" aria-labelledby="crm-xero">
      <header><h2 id="crm-xero">Xero insights</h2>
        <Link href="/admin/operations/financials/" prefetch={false}>View analysis →</Link>
      </header>
      <dl>
        <div><dt>Payments received</dt><dd>{received === null ? "Unavailable" : money.format(received)}</dd><small>Linked project invoices · all time</small></div>
        <div><dt>Outstanding</dt><dd>{debt ? money.format(debt.total) : "Unavailable"}</dd><small>All open customer invoices</small></div>
        <div><dt>Overdue</dt><dd>{debt ? money.format(debt.total - debt.ageing.current) : "Unavailable"}</dd><small>Included in outstanding</small></div>
      </dl>
      <footer>Last successful sync · Projects {stamp(sync.data?.finished_at ?? null)} · Receivables {stamp(snapshot?.fetchedAt ?? null)}</footer>
      {snapshot?.warnings.map((warning, i) => <p key={i}>{warning}</p>)}
    </section>
  );
}
