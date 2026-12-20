import { authorizeCronRequest } from "@/lib/cron/authorize-cron";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Retired. External invocations must not modify or email historical quotes.
export async function GET(request: Request) {
  if (!authorizeCronRequest(request).ok) {
    return NextResponse.json({ ok: false, error: "Unauthorised" }, { status: 401 });
  }
  return NextResponse.json({ ok: true, skipped: true, reason: "Historical quotes are read-only." });
}
