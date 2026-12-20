import type { AdminSectionId } from "@/lib/admin/navigation";
import { canAccessNavItem } from "@/lib/auth/permissions";
import type { AdminRole } from "@/lib/auth/types";
import { getOverviewOps } from "./dashboard/overview-ops";
import { adminOrdersDb } from "@/lib/orders/admin-db";
import { getEnquiryCounts } from "./dashboard/enquiry-counts";

/**
 * Menu badges: only things that need someone to act. New enquiries not yet
 * reviewed, paid shop orders not yet dispatched, and active projects whose
 * next step is overdue. Shared enquiry summary and head-only counts; any failure just hides the badge.
 */
export async function getNavBadges(role: AdminRole): Promise<Partial<Record<AdminSectionId, number>>> {
  const badges: Partial<Record<AdminSectionId, number>> = {};
  const jobs: Promise<void>[] = [];
  if (canAccessNavItem(role, "rfqs")) {
    jobs.push(
      (async () => {
        const counts = await getEnquiryCounts();
        if (counts?.newEnquiries) badges.enquiries = counts.newEnquiries;
      })(),
    );
  }
  if (canAccessNavItem(role, "operations")) {
    jobs.push(
      (async () => {
        const { attention } = await getOverviewOps(role);
        if (attention.opsOverdueActions) badges.projects = attention.opsOverdueActions;
      })(),
    );
  }
  if (canAccessNavItem(role, "online-purchases")) {
    jobs.push(
      (async () => {
        const db = await adminOrdersDb();
        const { count, error } = await db
          .from("catalogue_orders")
          .select("id", { count: "exact", head: true })
          .eq("payment_status", "paid")
          .not("status", "in", "(cancelled,completed)")
          .is("dispatched_on", null)
          .is("delivered_on", null);
        if (!error && count) badges.shop = count;
      })(),
    );
  }
  await Promise.allSettled(jobs);
  return badges;
}
