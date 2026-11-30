import { NextResponse } from "next/server";
import { getCurrentAdmin } from "@/lib/auth/get-current-user";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { APK_BUCKET, APK_DOWNLOAD_NAME } from "@/lib/mobile/apk";
import { latestApk } from "@/lib/mobile/apk-store";

export const dynamic = "force-dynamic";

/**
 * "Install now": signed-in admin users only. Redirects to a two-minute link
 * to the current APK in private Storage; the phone then offers to install it.
 */
export async function GET(request: Request) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.redirect(new URL("/admin/login/", request.url));
  const db = createServiceRoleClient();
  const release = await latestApk(db);
  if (!release) return NextResponse.redirect(new URL("/admin/app/?missing=1", request.url));
  const signed = await db.storage.from(APK_BUCKET).createSignedUrl(release.path, 120, { download: APK_DOWNLOAD_NAME });
  if (signed.error || !signed.data) {
    console.error("[mobile] apk link:", signed.error?.message);
    return NextResponse.redirect(new URL("/admin/app/?error=1", request.url));
  }
  const res = NextResponse.redirect(signed.data.signedUrl, 302);
  res.headers.set("Cache-Control", "no-store");
  return res;
}
