import { getEnquiryCounts } from "./enquiry-counts";
import { canAccessNavItem } from "@/lib/auth/permissions";
import type { AdminRole } from "@/lib/auth/types";
import { adminOrdersDb } from "@/lib/orders/admin-db";
import { createClient } from "@/lib/supabase/server";
import {
  buildAttentionItems,
  type AttentionCounts,
  type AttentionItem,
} from "./attention";
import { getOverviewOps } from "./overview-ops";

const UNAVAILABLE: AttentionCounts = {
  newEnquiries: null,
  oldestNewSubmittedAt: null,
  informationRequired: null,
  siteMeasurement: null,
  readyForQuote: null,
  ordersAwaitingInvoice: null,
  failedEmails: null,
  failedEmailHref: null,
  quotesAwaitingApproval: null,
  quotesExpiringSoon: null,
};

type CountResult = { count: number | null; error: unknown };

function countOrNull(result: CountResult): number | null {
  return result.error ? null : (result.count ?? 0);
}

async function getRfqAttentionCounts(role: AdminRole): Promise<AttentionCounts> {
  try {
    const supabase = await createClient();
    const canOrders = canAccessNavItem(role, "online-purchases");
    const ordersDb = canOrders ? await adminOrdersDb().catch(() => null) : null;
    const ordersUnavailable = Promise.resolve({
      data: null,
      count: null,
      error: new Error("orders unavailable"),
    });
    const [
      enquiries,
      ordersAwaitingInvoice,
      failedRfqEmails,
      failedOrderEmails,
    ] = await Promise.all([
      getEnquiryCounts(),
      ordersDb
        ? ordersDb.from("catalogue_orders").select("id", { count: "exact", head: true }).eq("status", "pending_invoice")
        : ordersUnavailable,
      supabase
        .from("rfq_communications")
        .select("rfq_id", { count: "exact" })
        .eq("status", "failed")
        .order("created_at", { ascending: false })
        .limit(1),
      canOrders
        ? (ordersDb ?? supabase)
            .from("catalogue_orders")
            .select("id", { count: "exact" })
            .neq("status", "cancelled")
            .or("confirmation_email_status.eq.failed,internal_email_status.eq.failed")
            .order("created_at", { ascending: false })
            .limit(1)
        : Promise.resolve({ data: [] as { id: string }[], count: 0, error: null }),
    ]);

    const failedRfq = countOrNull(failedRfqEmails);
    const failedOrders = canOrders ? countOrNull(failedOrderEmails) : 0;
    const failedRfqId = failedRfqEmails.data?.[0]?.rfq_id as string | undefined;
    const failedOrderId = failedOrderEmails.data?.[0]?.id as string | undefined;

    return {
      ...(enquiries ?? UNAVAILABLE),
      ordersAwaitingInvoice: canOrders ? countOrNull(ordersAwaitingInvoice) : 0,
      failedEmails: failedRfq === null || failedOrders === null ? null : failedRfq + failedOrders,
      failedEmailHref: failedRfqId
        ? `/admin/rfqs/${failedRfqId}/#rfq-communication`
        : failedOrderId && canOrders
          ? `/admin/operations/online-purchases/?order=${failedOrderId}`
          : null,
      quotesAwaitingApproval: 0,
      quotesExpiringSoon: 0,
    };
  } catch {
    return UNAVAILABLE;
  }
}

/** Header bell list: enquiry, order, quote and Operations items that need action. */
export async function getAttentionItems(role: AdminRole): Promise<AttentionItem[]> {
  const [rfq, ops] = await Promise.all([getRfqAttentionCounts(role), getOverviewOps(role)]);
  return buildAttentionItems({ ...rfq, ...ops.attention });
}
