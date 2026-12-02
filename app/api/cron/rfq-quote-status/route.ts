import { NextResponse } from "next/server";
import { authorizeCronRequest } from "@/lib/cron/authorize-cron";
import { runConfiguredRfqStatusSync } from "@/lib/rfq/xero-status-store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const revalidate = 0;
export const maxDuration = 60;

/**
 * Xero quote status → enquiry list, every 30 minutes in working hours
 * (Supabase pg_cron posts here with the CRON_SECRET). Read-only on Xero.
 * Does nothing until RFQ_XERO_STATUS_SYNC_ENABLED=true.
 */
async function handle(request: Request) {
  const noStore = { "Cache-Control": "no-store" };
  if (!authorizeCronRequest(request).ok) return NextResponse.json({ ok: false, error: "Unauthorised" }, { status: 401, headers: noStore });
  if (process.env.RFQ_XERO_STATUS_SYNC_ENABLED !== "true") return NextResponse.json({ ok: true, skipped: "disabled" }, { headers: noStore });
  try {
    const result = await runConfiguredRfqStatusSync();
    if ("skipped" in result) return NextResponse.json({ ok: true, skipped: result.skipped }, { headers: noStore });
    return NextResponse.json(
      { ok: result.errors.length === 0, quotes_seen: result.quotes_seen, updated: result.updated, linked: result.linked, imported: result.imported, skipped: result.skipped_quotes, errors: result.errors.length },
      { headers: noStore },
    );
  } catch (error) {
    console.error("[rfq-quote-status] failed:", error instanceof Error ? error.message : error);
    return NextResponse.json({ ok: false, error: "Sync failed" }, { status: 502, headers: noStore });
  }
}

export const GET = handle;
export const POST = handle;
