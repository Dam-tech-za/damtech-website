// Server actions for the DamTech Ops Android app and the "Install Damtech App" page.
"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { writeAuditLog } from "@/lib/auth/audit";
import { canPerform } from "@/lib/auth/permissions";
import { getCurrentAdmin } from "@/lib/auth/get-current-user";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { loadProjectScope } from "@/lib/mobile/scope-store";
import { CREW_WIDGET_KINDS, WIDGET_HIDDEN_KINDS, widgetFeed, type ActivityRow, type FeedItem } from "@/lib/mobile/scope";
import { APK_BUCKET, APK_LATEST, APK_MAX_BYTES, checkApk, normaliseVersion, releasePath, type ApkRelease } from "@/lib/mobile/apk";

const tokenSchema = z.string().min(20).max(4096);

async function signedIn() {
  const admin = await getCurrentAdmin();
  if (!admin) throw new Error("not signed in");
  return admin;
}

/** After login: store this phone's push token for the signed-in user. */
export async function registerMobileDevice(token: string, appVersion: string): Promise<void> {
  const fcmToken = tokenSchema.parse(token);
  const admin = await signedIn();
  const row = {
    user_id: admin.profile.id,
    fcm_token: fcmToken,
    app_version: String(appVersion ?? "").slice(0, 20),
    last_seen_at: new Date().toISOString(),
    revoked_at: null,
  };
  // RLS: people only touch their own rows.
  const supabase = await createClient();
  const { error } = await supabase.from("mobile_devices").upsert(row, { onConflict: "fcm_token" });
  if (!error) return;
  // The phone was last signed in by someone else (their row blocks the upsert
  // under RLS). It is this person's phone now, so move the token to them.
  const service = createServiceRoleClient();
  const moved = await service.from("mobile_devices").upsert(row, { onConflict: "fcm_token" });
  if (moved.error) console.error("[mobile] register device:", moved.error.message);
}

/** Before sign-out: stop pushes to this phone. */
export async function revokeMobileDevice(token: string): Promise<void> {
  const parsed = tokenSchema.safeParse(token);
  if (!parsed.success) return;
  const admin = await getCurrentAdmin();
  if (!admin) return;
  const supabase = await createClient();
  const { error } = await supabase
    .from("mobile_devices")
    .update({ revoked_at: new Date().toISOString() })
    .eq("fcm_token", parsed.data)
    .eq("user_id", admin.profile.id);
  if (error) console.error("[mobile] revoke device:", error.message);
}

const prefsSchema = z.object({
  stage: z.boolean(),
  payment: z.boolean(),
  new_project: z.boolean(),
  schedule: z.boolean(),
  invoice: z.boolean(),
  details: z.boolean(),
});

/** Phone notifications: each switch maps to one event type. */
export async function saveNotificationPrefs(input: unknown): Promise<{ ok: true } | { error: string }> {
  const parsed = prefsSchema.safeParse(input);
  if (!parsed.success) return { error: "Those settings could not be read. Refresh and try again." };
  const admin = await getCurrentAdmin();
  if (!admin) return { error: "Sign in again to change your notifications." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("mobile_notification_prefs")
    .upsert({ user_id: admin.profile.id, ...parsed.data, updated_at: new Date().toISOString() });
  if (error) {
    console.error("[mobile] save prefs:", error.message);
    return { error: "Your notification settings could not be saved. Try again." };
  }
  return { ok: true };
}

/** The phone widget: latest five updates this person may see, without amounts. */
export async function loadWidgetFeedAction(): Promise<FeedItem[]> {
  const admin = await getCurrentAdmin();
  if (!admin) return [];
  try {
    const db = createServiceRoleClient();
    const scope = await loadProjectScope(db, admin);
    let query = db
      .from("ops_project_activity")
      .select("id, project_id, kind, summary, at")
      .not("kind", "in", `(${WIDGET_HIDDEN_KINDS.map((k) => `"${k}"`).join(",")})`)
      .order("at", { ascending: false })
      .limit(scope.kind === "all" ? 5 : 200);
    if (scope.kind === "crew") {
      if (!scope.projectIds.size) return [];
      query = query.in("kind", [...CREW_WIDGET_KINDS]).in("project_id", [...scope.projectIds]);
    }
    const { data: activity, error } = await query;
    if (error || !activity?.length) return [];
    const ids = [...new Set(activity.map((a) => a.project_id as string))];
    const { data: projects } = await db.from("ops_projects").select("id, title, project_lead_id").in("id", ids);
    return widgetFeed(activity as ActivityRow[], (projects ?? []) as { id: string; title: string; project_lead_id: string | null }[], scope);
  } catch (error) {
    console.error("[mobile] widget feed:", error instanceof Error ? error.message : error);
    return [];
  }
}

// ---------------------------------------------------------------------------
// Uploading a new app version (owner and admins)
// ---------------------------------------------------------------------------

async function apkManager() {
  const admin = await getCurrentAdmin();
  if (!admin || !canPerform(admin.profile.role, "manageSettings")) return null;
  return admin;
}

/** Step 1: a one-time upload link straight to private Storage (the file never passes through this server). */
export async function prepareApkUploadAction(input: { version: string; size: number }): Promise<{ path: string; uploadUrl: string } | { error: string }> {
  const admin = await apkManager();
  if (!admin) return { error: "Only the owner or an admin can upload the app." };
  const version = normaliseVersion(String(input.version ?? ""));
  if (!version) return { error: "Type the version from the GitHub build, e.g. 0.1.4." };
  if (!(input.size > 0) || input.size > APK_MAX_BYTES) return { error: "Choose the .apk file (at most 50 MB)." };
  const path = releasePath(version);
  const signed = await createServiceRoleClient().storage.from(APK_BUCKET).createSignedUploadUrl(path);
  if (signed.error || !signed.data) {
    console.error("[mobile] apk upload url:", signed.error?.message);
    return { error: "The upload could not be started. Try again." };
  }
  return { path, uploadUrl: signed.data.signedUrl };
}

/** Step 2: check the uploaded file really is a signed APK, then make it the one "Install now" hands out. */
export async function finishApkUploadAction(input: { path: string; version: string }): Promise<{ ok: true; version: string } | { error: string }> {
  const admin = await apkManager();
  if (!admin) return { error: "Only the owner or an admin can upload the app." };
  const version = normaliseVersion(String(input.version ?? ""));
  if (!version || !/^releases\/[0-9.]+-\d{14}\.apk$/.test(String(input.path)) || !input.path.startsWith(`releases/${version}-`)) {
    return { error: "That upload could not be matched. Try again." };
  }
  const storage = createServiceRoleClient().storage.from(APK_BUCKET);
  const file = await storage.download(input.path);
  if (file.error || !file.data) return { error: "The uploaded file could not be found. Try again." };
  const bytes = new Uint8Array(await file.data.arrayBuffer());
  const check = checkApk(bytes);
  if (!check.ok) {
    await storage.remove([input.path]);
    return { error: check.reason };
  }
  const release: ApkRelease = {
    path: input.path,
    version,
    size: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    uploaded_at: new Date().toISOString(),
    uploaded_by: admin.profile.full_name || admin.profile.email,
  };
  const saved = await storage.upload(APK_LATEST, new Blob([JSON.stringify(release)], { type: "application/json" }), {
    upsert: true,
    contentType: "application/json",
    cacheControl: "0",
  });
  if (saved.error) {
    console.error("[mobile] apk latest:", saved.error.message);
    return { error: "The app was uploaded but could not be made current. Try again." };
  }
  await writeAuditLog({
    actorUserId: admin.user.id,
    actorEmail: admin.user.email,
    action: "mobile_app.upload",
    entityType: "mobile_app",
    entityId: null,
    afterData: { version, size: release.size, sha256: release.sha256, path: release.path },
  });
  revalidatePath("/admin/app/");
  return { ok: true, version };
}
