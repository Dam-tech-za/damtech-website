"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { refreshXeroStatusesAction } from "@/app/admin/rfqs/new/actions";

/** Reads Xero quote statuses now instead of waiting for the half-hourly sync. */
export function RfqXeroRefreshButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  return (
    <span className="rfq-xero-refresh">
      <button
        type="button"
        className="admin-btn admin-btn--secondary"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const result = await refreshXeroStatusesAction();
            setMessage(result.message);
            router.refresh();
          })
        }
      >
        {pending ? "Checking Xero…" : "Update from Xero"}
      </button>
      {message ? <span className="rfq-xero-refresh__note" role="status">{message}</span> : null}
    </span>
  );
}
