import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/require-admin";
import { canPerform } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { latestApk } from "@/lib/mobile/apk-store";
import { formatSize } from "@/lib/mobile/apk";
import { prefsFromRow } from "@/lib/mobile/scope";
import { AdminInfoBanner, AdminPageHeader } from "@/components/admin/ui";
import { AppInstallCard, ApkUploadCard, PhoneNotificationsCard } from "@/components/admin/mobile/AppPageParts";

export const metadata: Metadata = { title: "Install Damtech App" };
export const dynamic = "force-dynamic";

type PageProps = { searchParams: Promise<{ missing?: string; error?: string }> };

const fmtDate = (iso: string) =>
  new Intl.DateTimeFormat("en-ZA", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Johannesburg" }).format(new Date(iso));

/** Left menu → Install Damtech App: the phone app, its notification switches and (owner/admin) new versions. */
export default async function InstallAppPage({ searchParams }: PageProps) {
  const admin = await requireAdmin();
  const sp = await searchParams;
  const canUpload = canPerform(admin.profile.role, "manageSettings");

  const [release, prefsRow] = await Promise.all([
    latestApk(createServiceRoleClient()).catch(() => null),
    createClient()
      .then((supabase) => supabase.from("mobile_notification_prefs").select("*").eq("user_id", admin.profile.id).maybeSingle())
      .then((r) => r.data)
      .catch(() => null),
  ]);

  return (
    <div className="admin-stack--page dt-app">
      <AdminPageHeader title="Install Damtech App" description="Projects, updates and notifications on your Android phone." />
      {sp.missing ? <AdminInfoBanner tone="warning">The app has not been uploaded yet. {canUpload ? "Upload it below." : "Ask André or the office."}</AdminInfoBanner> : null}
      {sp.error ? <AdminInfoBanner tone="warning">The download could not be started. Try again in a moment.</AdminInfoBanner> : null}

      <AppInstallCard
        available={Boolean(release)}
        version={release?.version ?? null}
        detail={release ? `Version ${release.version} · ${formatSize(release.size)} · ${fmtDate(release.uploaded_at)}` : null}
      />

      <PhoneNotificationsCard initial={prefsFromRow(prefsRow as Record<string, unknown> | null)} />

      {canUpload ? (
        <ApkUploadCard current={release ? `Version ${release.version}, uploaded ${fmtDate(release.uploaded_at)} by ${release.uploaded_by}` : null} />
      ) : null}
    </div>
  );
}
