// Talks to the DamTech Ops Android app when the admin panel runs inside it.
// Outside the app every function is a no-op, so the website is unchanged in a browser.
"use client";

import type { FeedItem } from "./scope";

type DamtechAppPlugin = {
  /** v2 apps also return widgetKey (64 hex); v1 apps do not. */
  getPushToken(): Promise<{ token: string; platform: "android"; widgetKey?: string }>;
  setWidgetFeed(o: { items: FeedItem[] }): Promise<void>;
  /** v2: the home-screen widgets fetch fresh data themselves. */
  refreshWidgets?(): Promise<void>;
  /** v2: open a link outside the app (Chrome), e.g. the APK download. */
  openExternal?(o: { url: string }): Promise<void>;
  signOut(): Promise<void>;
  info(): Promise<{ versionName: string; versionCode: number }>;
};

function plugin(): DamtechAppPlugin | null {
  const cap = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean; Plugins?: Record<string, unknown> } }).Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  return (cap.Plugins?.DamtechApp as DamtechAppPlugin) ?? null;
}

export const isInApp = () => plugin() !== null;

/** The installed app's version, or null in a browser. */
export async function appInfo(): Promise<{ versionName: string; versionCode: number } | null> {
  try {
    return (await plugin()?.info()) ?? null;
  } catch {
    return null;
  }
}

/**
 * After login: register this phone for the signed-in user (server action
 * stores it), with the widget key when the app has one. Returns true when saved.
 */
export async function registerPhone(save: (token: string, appVersion: string, widgetKey?: string | null) => Promise<unknown>): Promise<boolean> {
  const p = plugin();
  if (!p) return false;
  try {
    const [{ token, widgetKey }, info] = await Promise.all([p.getPushToken(), p.info()]);
    await save(token, info.versionName, widgetKey ?? null);
    return true;
  } catch {
    // push not configured in this build, or permission refused: the app still works
    return false;
  }
}

/** Ask the home-screen widgets to fetch fresh data (v2 apps; no-op otherwise). */
export async function refreshAppWidgets() {
  await plugin()?.refreshWidgets?.().catch(() => {});
}

/** Open a link in Chrome from inside the app. Returns false outside the app or on old builds. */
export async function openExternal(url: string): Promise<boolean> {
  const p = plugin();
  if (!p?.openExternal) return false;
  try {
    await p.openExternal({ url });
    return true;
  } catch {
    return false;
  }
}

/** Push the latest updates (up to 30) this role may see to the widget. */
export async function refreshWidget(items: FeedItem[]) {
  await plugin()?.setWidgetFeed({ items: items.slice(0, 30) }).catch(() => {});
}

/**
 * Before sign-out: stop pushes to this phone (the server marks the device
 * revoked, the app deletes its token) and clear the widget.
 */
export async function appSignOut(revoke?: (token: string) => Promise<unknown>) {
  const p = plugin();
  if (!p) return;
  if (revoke) {
    try {
      const { token } = await p.getPushToken();
      await revoke(token);
    } catch {
      // no token in this build: nothing was registered
    }
  }
  await p.signOut().catch(() => {});
}
