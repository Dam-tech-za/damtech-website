"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { appInfo, isInApp } from "@/lib/mobile/app-bridge";
import { NOTIFICATION_PREFS, type NotificationPrefs } from "@/lib/mobile/scope";
import { APK_CONTENT_TYPE, normaliseVersion } from "@/lib/mobile/apk";
import { finishApkUploadAction, prepareApkUploadAction, saveNotificationPrefs } from "@/app/admin/mobile-actions";
import { AdminButton, AdminField, AdminInput } from "@/components/admin/ui";

// ---------------------------------------------------------------------------
// The app: icon, text, Install now
// ---------------------------------------------------------------------------

export function AppInstallCard({ available, version, detail }: { available: boolean; version: string | null; detail: string | null }) {
  const [installed, setInstalled] = useState<string | null>(null);
  const [inApp, setInApp] = useState(false);

  useEffect(() => {
    if (!isInApp()) return;
    void appInfo().then((info) => {
      setInApp(true);
      setInstalled(info?.versionName ?? null);
    });
  }, []);

  const outdated = Boolean(inApp && installed && version && installed !== version && !installed.startsWith(`${version}.`));

  return (
    <section className="dt-app-card" aria-labelledby="dt-app-title">
      {/* eslint-disable-next-line @next/next/no-img-element -- small fixed app icon */}
      <img src="/app/damtech-ops-icon.png" alt="" width={96} height={96} className="dt-app-card__icon" />
      <div className="dt-app-card__body">
        <h2 id="dt-app-title" className="dt-app-card__title">DamTech Ops</h2>
        <p className="dt-app-card__lead">
          Your projects in your pocket: see every job by stage, get a notification when a project moves on, and keep the latest
          updates on your home screen with the widget.
        </p>
        {detail ? <p className="dt-app-card__meta">{detail} · Android</p> : null}

        {inApp && !outdated ? (
          <p className="dt-app-card__status">You are using the app{installed ? ` (version ${installed})` : ""}.</p>
        ) : available ? (
          <a href="/admin/app/download/" className="admin-btn admin-btn--primary dt-app-card__install" rel="nofollow">
            {outdated ? "Install the new version" : "Install now"}
          </a>
        ) : (
          <p className="dt-app-card__status">The app has not been uploaded yet.</p>
        )}

        <details className="dt-app-card__steps">
          <summary>How to install</summary>
          <ol>
            <li>Open this page on your Android phone and tap <strong>Install now</strong>.</li>
            <li>Open the downloaded file. The first time, allow your browser to <strong>install unknown apps</strong>.</li>
            <li>Open DamTech Ops and sign in with your usual admin login and code.</li>
            <li>Allow notifications when the phone asks.</li>
            <li>Optional: touch and hold the home screen → Widgets → <strong>DamTech · Project updates</strong>.</li>
          </ol>
          <p>The app is not in the Play Store and is not available for iPhone. New versions are installed the same way, over the old one.</p>
        </details>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Phone notifications: six switches
// ---------------------------------------------------------------------------

export function PhoneNotificationsCard({ initial }: { initial: NotificationPrefs }) {
  const [prefs, setPrefs] = useState<NotificationPrefs>(initial);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const toggle = (key: keyof NotificationPrefs) => {
    const next = { ...prefs, [key]: !prefs[key] };
    const before = prefs;
    setPrefs(next);
    setMessage(null);
    startTransition(async () => {
      const result = await saveNotificationPrefs(next);
      if ("error" in result) {
        setPrefs(before);
        setMessage({ ok: false, text: result.error });
      } else {
        setMessage({ ok: true, text: "Saved." });
      }
    });
  };

  return (
    <section className="admin-section dt-app-prefs" id="notifications" aria-labelledby="dt-app-prefs-title">
      <header className="admin-section__header">
        <div>
          <h2 id="dt-app-prefs-title" className="admin-section__title">Phone notifications</h2>
          <p className="admin-section__description">Which changes make your phone ring. The widget always shows the latest updates you may see.</p>
        </div>
      </header>
      <ul className="dt-switches">
        {NOTIFICATION_PREFS.map((p) => (
          <li key={p.key}>
            <span id={`pref-${p.key}`}>{p.label}</span>
            <button
              type="button"
              role="switch"
              aria-checked={prefs[p.key]}
              aria-labelledby={`pref-${p.key}`}
              className={`dt-switch${prefs[p.key] ? " is-on" : ""}`}
              disabled={pending}
              onClick={() => toggle(p.key)}
            >
              <span className="dt-switch__knob" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <p className="dt-app-note">Xero sync and daily/weekly reminders are never sent to the phone.</p>
      <p className="dt-app-note" role="status" aria-live="polite">
        {message ? <span className={message.ok ? "dt-ok" : "dt-bad"}>{message.text}</span> : null}
      </p>
    </section>
  );
}

// ---------------------------------------------------------------------------
// New version (owner and admins)
// ---------------------------------------------------------------------------

export function ApkUploadCard({ current }: { current: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get("apk");
    const version = normaliseVersion(String(data.get("version") ?? ""));
    if (!(file instanceof File) || !file.size) return setMessage({ ok: false, text: "Choose the .apk file." });
    if (!version) return setMessage({ ok: false, text: "Type the version from the GitHub build, e.g. 0.1.4." });
    setBusy(true);
    setMessage(null);
    try {
      const prep = await prepareApkUploadAction({ version, size: file.size });
      if ("error" in prep) throw new Error(prep.error);
      const put = await fetch(prep.uploadUrl, { method: "PUT", body: file, headers: { "content-type": APK_CONTENT_TYPE } });
      if (!put.ok) throw new Error("The upload did not finish. Check your connection and try again.");
      const done = await finishApkUploadAction({ path: prep.path, version });
      if ("error" in done) throw new Error(done.error);
      form.reset();
      setMessage({ ok: true, text: `Version ${done.version} is now the one Install now hands out.` });
      router.refresh();
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : "The upload failed." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="admin-section" aria-labelledby="dt-app-upload-title">
      <header className="admin-section__header">
        <div>
          <h2 id="dt-app-upload-title" className="admin-section__title">New app version</h2>
          <p className="admin-section__description">
            Owner and admins. Download the signed build from GitHub (damtech-ai-operations → Actions → DamTech Ops APK), unzip it and
            upload the .apk here. {current ? `Now: ${current}.` : "Nothing uploaded yet."}
          </p>
        </div>
      </header>
      <form className="ops-form ops-form--inline dt-app-upload" onSubmit={onSubmit}>
        <AdminField label="Version" htmlFor="apk-version">
          <AdminInput id="apk-version" name="version" placeholder="0.1.4" maxLength={30} inputMode="decimal" />
        </AdminField>
        <AdminField label="App file (.apk)" htmlFor="apk-file" className="ops-form__grow">
          <AdminInput id="apk-file" name="apk" type="file" accept=".apk,application/vnd.android.package-archive" />
        </AdminField>
        <AdminButton type="submit" variant="secondary" disabled={busy}>
          {busy ? "Uploading…" : "Upload"}
        </AdminButton>
      </form>
      <p className="dt-app-note" role="status" aria-live="polite">
        {message ? <span className={message.ok ? "dt-ok" : "dt-bad"}>{message.text}</span> : null}
      </p>
    </section>
  );
}
