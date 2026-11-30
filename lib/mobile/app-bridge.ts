// Talks to the DamTech Ops Android app when the admin panel runs inside it.
// Outside the app every function is a no-op, so the website is unchanged in a browser.
"use client";

import type { FeedItem } from "./scope";

type DamtechAppPlugin = {
  getPushToken(): Promise<{ token: string; platform: "android" }>;
  setWidgetFeed(o: { items: FeedItem[] }): Promise<void>;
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

/** After login: register this phone for the signed-in user (server action stores it). */
export async function registerPhone(save: (token: string, appVersion: string) => Promise<unknown>) {
  const p = plugin();
  if (!p) return;
  try {
    const [{ token }, info] = await Promise.all([p.getPushToken(), p.info()]);
    await save(token, info.versionName);
  } catch {
    // push not configured in this build, or permission refused: the app still works
  }
}

/** On every admin page load: refresh the widget with the latest updates this role may see. */
export async function refreshWidget(items: FeedItem[]) {
  await plugin()?.setWidgetFeed({ items: items.slice(0, 5) }).catch(() => {});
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
