/**
 * The DamTech Ops APK on the "Install Damtech App" page. The signed APK is
 * built on GitHub (damtech-ai-operations, workflow "DamTech Ops APK") and
 * uploaded here by the owner or an admin; it is kept in the private Storage
 * bucket below and handed out only to signed-in admin users.
 * Pure helpers only (no database access).
 */

export const APK_BUCKET = "mobile-app";
export const APK_LATEST = "latest.json";
export const APK_MAX_BYTES = 50 * 1024 * 1024;
export const APK_CONTENT_TYPE = "application/vnd.android.package-archive";
export const APK_DOWNLOAD_NAME = "DamTech-Ops.apk";

export type ApkRelease = {
  path: string;
  version: string;
  size: number;
  sha256: string;
  uploaded_at: string;
  uploaded_by: string;
};

/** "0.1.4", "0.1.4.1" or "v0.1.4" (as in the GitHub artifact name damtech-ops-0.1.4.1). */
export function normaliseVersion(input: string): string | null {
  const v = input.trim().replace(/^damtech-ops-/i, "").replace(/^v/i, "").replace(/\.apk$/i, "").replace(/\.zip$/i, "");
  return /^\d{1,3}(\.\d{1,4}){1,3}$/.test(v) ? v : null;
}

/** Storage path for one upload: releases/<version>-<timestamp>.apk */
export function releasePath(version: string, now: Date = new Date()): string {
  return `releases/${version}-${now.toISOString().replace(/[-:.TZ]/g, "").slice(0, 14)}.apk`;
}

const ascii = (s: string) => Array.from(s, (c) => c.charCodeAt(0));

function contains(bytes: Uint8Array, needle: number[]): boolean {
  outer: for (let i = 0; i + needle.length <= bytes.length; i++) {
    for (let j = 0; j < needle.length; j++) if (bytes[i + j] !== needle[j]) continue outer;
    return true;
  }
  return false;
}

/**
 * True when the bytes are a zip (PK\x03\x04) that carries an Android manifest
 * and an APK signature block (v2+). An unsigned build fails the last check;
 * a debug-signed one passes, so upload the release build from GitHub.
 */
export function checkApk(bytes: Uint8Array): { ok: true } | { ok: false; reason: string } {
  if (bytes.length < 1024) return { ok: false, reason: "That file is too small to be the app." };
  if (bytes.length > APK_MAX_BYTES) return { ok: false, reason: "The app file can be at most 50 MB." };
  if (!(bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04)) {
    return { ok: false, reason: "That is not an Android app (.apk). If you downloaded a .zip from GitHub, unzip it first." };
  }
  if (!contains(bytes, ascii("AndroidManifest.xml"))) return { ok: false, reason: "That zip is not an Android app (no manifest)." };
  if (!contains(bytes, ascii("APK Sig Block 42"))) return { ok: false, reason: "That app is not signed. Upload the signed release APK." };
  return { ok: true };
}

export function parseRelease(raw: unknown): ApkRelease | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.path !== "string" || !r.path.startsWith("releases/") || !r.path.endsWith(".apk")) return null;
  if (typeof r.version !== "string" || typeof r.uploaded_at !== "string") return null;
  return {
    path: r.path,
    version: r.version,
    size: typeof r.size === "number" ? r.size : 0,
    sha256: typeof r.sha256 === "string" ? r.sha256 : "",
    uploaded_at: r.uploaded_at,
    uploaded_by: typeof r.uploaded_by === "string" ? r.uploaded_by : "",
  };
}

export function formatSize(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
