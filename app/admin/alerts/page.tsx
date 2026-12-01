import Link from "next/link";
import type { Metadata } from "next";
import { adminOpsDb } from "@/lib/operations/admin-db";
import { loadFeedFor } from "@/lib/mobile/feed-store";
import { AdminPageHeader } from "@/components/admin/ui";
import { PullToRefresh } from "@/components/admin/mobile/PullToRefresh";
import { FeedList } from "@/components/admin/mobile/FeedList";

export const metadata: Metadata = { title: "Alerts" };
export const dynamic = "force-dynamic";

/** Phone: the updates feed (same rules as the widget) and a link to the notification switches. */
export default async function AlertsPage() {
  const { db, admin } = await adminOpsDb();
  const feed = await loadFeedFor(db, admin, 50);
  return (
    <PullToRefresh>
      <div className="admin-stack--page dt-phone">
        <AdminPageHeader title="Alerts" description="Project updates you may see, newest first. Amounts are never shown here." />
        <Link href="/admin/app/#notifications" className="dt-link">Phone notification settings</Link>
        <section className="dt-card">
          <FeedList items={feed} />
        </section>
      </div>
    </PullToRefresh>
  );
}
