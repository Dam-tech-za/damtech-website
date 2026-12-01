"use client";

import { useEffect, useState } from "react";
import { appInfo, openExternal } from "@/lib/mobile/app-bridge";
import { isUpdateAvailable } from "@/lib/mobile/apk";
import { updateLinkAction } from "@/app/admin/mobile-actions";

/**
 * Inside the app only: a slim "Update available" banner when the newest
 * uploaded APK is newer than the phone's build. Tap: the server hands out a
 * two-minute link, which opens in Chrome; Android installs it over the old one.
 */
export function AppUpdateBanner({ latest }: { latest: { version: string; version_code: number | null } | null }) {
  const [installed, setInstalled] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!latest) return;
    void appInfo().then((info) => setInstalled(info?.versionCode ?? null));
  }, [latest]);

  if (!latest || !isUpdateAvailable(latest, installed)) return null;

  const install = async () => {
    setBusy(true);
    setError(null);
    try {
      const link = await updateLinkAction(installed ?? 0);
      if (!link) throw new Error("No newer version found.");
      if (!(await openExternal(link.url))) window.location.href = link.url;
    } catch (e) {
      setError(e instanceof Error ? e.message : "The download could not start.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="dt-update" role="status">
      <span>Update available ({latest.version})</span>
      <button type="button" className="dt-update__btn" onClick={install} disabled={busy}>
        {busy ? "Opening…" : "Install"}
      </button>
      {error ? <span className="dt-bad">{error}</span> : null}
    </div>
  );
}
