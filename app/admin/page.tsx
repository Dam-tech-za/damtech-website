import { Suspense } from "react";
import "./sales.css";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/require-admin";
import { getDashboardMetrics } from "@/lib/admin/dashboard/get-dashboard-metrics";
import { getOverviewOps } from "@/lib/admin/dashboard/overview-ops";
import { parseDashboardRange } from "@/lib/admin/dashboard/types";
import { DashboardHeaderControls } from "@/components/admin/dashboard/DashboardHeaderControls";
import { OverviewAccounting } from "@/components/admin/dashboard/OverviewAccounting";
import { RfqWorkflow } from "@/components/admin/dashboard/RfqWorkflow";
import { ProvisionalPipeline } from "@/components/admin/dashboard/ProvisionalPipeline";
import { BreakdownPanel } from "@/components/admin/dashboard/BreakdownPanel";
import { RecentActivity } from "@/components/admin/dashboard/RecentActivity";
import { RecentRfqs } from "@/components/admin/dashboard/RecentRfqs";
import {
  AdminErrorState,
  AdminInfoBanner,
  AdminPageHeader,
} from "@/components/admin/ui";

type PageProps = {
  searchParams: Promise<{ range?: string | string[]; password?: string }>;
};

export default async function AdminDashboardPage({ searchParams }: PageProps) {
  const admin = await requireAdmin();
  const params = await searchParams;
  const rangeId = parseDashboardRange(params.range);
  const [metrics, ops] = await Promise.all([getDashboardMetrics(rangeId, params.range !== undefined), getOverviewOps(admin.profile.role)]);
  const hasProvisional =
    metrics.provisional.linerAreaM2 > 0 || metrics.provisional.tankCapacityKl > 0 || metrics.provisional.torchOnAreaM2 > 0;

  const largest = Math.max(1, ...metrics.rfqStages.map(stage => stage.count));
  const projects = [
    ["Active projects", ops.activeProjects, "/admin/operations/projects/"],
    ["Awaiting review", ops.needsReview, "/admin/operations/projects/"],
    ["Overdue actions", ops.attention.opsOverdueActions, "/admin/operations/"],
    ["Supplier orders needing action", ops.attention.opsSupplierOrders, "/admin/operations/procurement/"],
  ] as const;
  return (
    <div className="admin-stack--page dash">
      <AdminPageHeader title="Sales pipeline" primaryAction={{ href: "/admin/rfqs/", label: "Open enquiries" }} />

      {params.password === "changed" ? (
        <AdminInfoBanner tone="info">
          Your password has been changed. Use it next time you sign in with
          email.
        </AdminInfoBanner>
      ) : null}

      {metrics.loadError ? (
        <AdminErrorState
          title="Live figures could not be loaded."
          message="Figures are unavailable. Refresh in a moment. If this continues, check System health under Settings."
        />
      ) : (<>
      <section className="crm-panel" aria-label="Enquiry stages">
        <header><h2>Enquiries by stage</h2><span>Open stages and Xero wins</span></header>
        <ol className="crm-stages">
          {metrics.rfqStages.map(({ status: id, label, count, href }) => {
            return <li key={id}>
              <Link href={href} prefetch={false}>
                <span>{label}</span><strong>{count}</strong>
                <span className="crm-track" aria-hidden><span style={{ width: `${100 * count / largest}%` }} /></span>
              </Link>
            </li>;
          })}
        </ol>
        <footer>{metrics.primary.newRfqs} received · {metrics.rangeLabel}
          {metrics.primary.newRfqsDelta != null && ` · ${metrics.primary.newRfqsDelta > 0 ? "+" : ""}${metrics.primary.newRfqsDelta} vs previous period`}</footer>
      </section>

      <RecentRfqs rows={metrics.recentRfqs.slice(0, 5)} />

      {params.range === undefined ? (
        <Link className="dash-more__summary" href="/admin/?range=30d#enquiry-detail" prefetch={false}>
          View enquiry statistics and recent activity →
        </Link>
      ) : (
      <section id="enquiry-detail" className="dash-more">
        <h2 className="dash-more__summary">Enquiry statistics and recent activity</h2>
        <div className="admin-stack--page">
          <DashboardHeaderControls rangeId={rangeId} />
          <RfqWorkflow stages={metrics.rfqStages} />
          {hasProvisional ? <ProvisionalPipeline provisional={metrics.provisional} /> : null}
          <div className="dash-split">
            <BreakdownPanel title="Enquiries by service" rows={metrics.services} emptyTitle="No enquiries in this period." />
            <BreakdownPanel title="Enquiries by province" rows={metrics.provinces} emptyTitle="No enquiries in this period." />
          </div>
          <RecentActivity items={metrics.recentActivity} />
        </div>
        <Link href="/admin/" prefetch={false}>Hide detail</Link>
      </section>)}
      </>)}

      <section className="crm-panel" aria-label="Project workload">
        <header><h2>Projects</h2><Link href="/admin/operations/calendar/" prefetch={false}>Calendar →</Link></header>
        <div className="crm-projects">
          {projects.map(([label, value, href]) => (
            <Link key={label} href={href} prefetch={false}><span>{label}</span><strong>{value ?? "—"}</strong></Link>
          ))}
        </div>
        {ops.attention.unmatchedXero != null && ops.attention.unmatchedXero > 0 && (
          <footer><Link href="/admin/operations/xero-review/" prefetch={false}>Review unmatched Xero invoices ({ops.attention.unmatchedXero}) →</Link></footer>
        )}
      </section>
      {admin.profile.role === "owner" && (
        <Link className="dash-more__summary" href="/admin/traffic/" prefetch={false}>
          View website traffic →
        </Link>
      )}
      <Suspense fallback={null}><OverviewAccounting /></Suspense>
    </div>
  );
}
