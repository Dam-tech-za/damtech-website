import { NextResponse } from "next/server";
import { authorizeCronRequest } from "@/lib/cron/authorize-cron";
import { refreshFinancials } from "@/lib/operations/financials-store";
import { runConfiguredXeroSync } from "@/lib/operations/run-sync";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const revalidate = 0;
export const maxDuration = 60;

/**
 * Daily Xero job (Vercel cron 04:45 UTC). Protected by CRON_SECRET.
 *
 * 1. Financials refresh: read-only reports for Operations → Financials
 *    (about 7 Xero calls, skipped if a refresh ran in the last 3 hours).
 *    Always runs: it was gated behind OPS_XERO_SYNC_ENABLED until 8 Dec 2026,
 *    which left the Financials page stale with no cron run ever recorded.
 * 2. Quote/invoice → project sync: only when OPS_XERO_SYNC_ENABLED=true.
 *
 * Every run that gets past auth leaves an ops_sync_runs row (the financials
 * run, and the project sync when enabled). Unauthorised calls are logged
 * but never write rows, so the public endpoint cannot be used to fill the table.
 */
async function handle(request: Request) {
  const noStore = { "Cache-Control": "no-store" };
  const auth = authorizeCronRequest(request);
  if (!auth.ok) {
    console.error("[cron/xero-sync] unauthorised:", auth.reason);
    return NextResponse.json({ ok: false, error: "Unauthorised" }, { status: 401, headers: noStore });
  }

  const financials = await refreshFinancials("cron", { maxAgeMinutes: 180 });
  if (!financials.ok) console.error("[cron/xero-sync] financials:", financials.reason, financials.message);

  const projectSyncEnabled = process.env.OPS_XERO_SYNC_ENABLED === "true";
  const result = projectSyncEnabled ? await runConfiguredXeroSync("cron") : null;

  const failed = (!financials.ok && financials.reason !== "already_running") || result?.status === "failed";
  return NextResponse.json(
    {
      ok: !failed,
      financials: financials.ok ? { status: "ok", fetchedAt: financials.fetchedAt } : { status: financials.reason, message: financials.message },
      projects: result
        ? { status: result.status, reason: result.reason, counts: result.counts, errors: result.errors.length }
        : { status: "skipped", reason: "OPS_XERO_SYNC_ENABLED is not true" },
    },
    { status: failed ? 502 : 200, headers: noStore },
  );
}

export const GET = handle;
export const POST = handle;
