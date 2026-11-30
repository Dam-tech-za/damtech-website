import type { SupabaseClient } from "@supabase/supabase-js";
import { APK_BUCKET, APK_LATEST, parseRelease, type ApkRelease } from "./apk";

/** The APK that "Install now" hands out, or null if none has been uploaded yet. Server only. */
export async function latestApk(db: SupabaseClient): Promise<ApkRelease | null> {
  const { data, error } = await db.storage.from(APK_BUCKET).download(APK_LATEST);
  if (error || !data) return null;
  try {
    return parseRelease(JSON.parse(await data.text()));
  } catch {
    return null;
  }
}
