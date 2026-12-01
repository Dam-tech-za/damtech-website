import Link from "next/link";
import type { FeedItem } from "@/lib/mobile/scope";
import { stageColour } from "@/lib/mobile/scope";
import { formatOpsDateTime } from "@/components/admin/operations/ops-format";

const CATEGORY_LABELS: Record<FeedItem["category"], string> = {
  stage: "Stage",
  payment: "Payment",
  new_project: "New project",
  schedule: "Schedule",
  invoice: "Invoice",
  details: "Details",
};

/** Updates as on the widget: project, what changed, when; a dot in the project's stage colour. */
export function FeedList({ items, empty = "No updates yet." }: { items: FeedItem[]; empty?: string }) {
  if (!items.length) return <p className="dt-muted">{empty}</p>;
  return (
    <ul className="dt-feed">
      {items.map((f) => (
        <li key={f.id}>
          <Link href={`/admin/operations/projects/${f.project_id}/`} className="dt-feed__row">
            <span className="dt-dot" style={{ background: stageColour(f.stage) }} aria-hidden />
            <span className="dt-feed__text">
              <span className="dt-feed__title">{f.title}</span>
              <span>{f.change}</span>
              <span className="dt-muted">
                {CATEGORY_LABELS[f.category]} · {formatOpsDateTime(f.at)}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
