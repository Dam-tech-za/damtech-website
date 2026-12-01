"use client";

import { useEffect } from "react";
import { isInApp, refreshWidget, registerPhone } from "@/lib/mobile/app-bridge";
import { loadWidgetFeedAction, registerMobileDevice } from "@/app/admin/mobile-actions";

// v2: the key changed so phones registered by the v1 bridge register once more
// (now with their widget key).
const REGISTERED_KEY = "damtech-ops-registered-v2";
const FEED_AT_KEY = "damtech-ops-feed-at";
const FEED_EVERY_MS = 5 * 60 * 1000;

function readNumber(key: string): number {
  try {
    return Number(window.sessionStorage.getItem(key)) || 0;
  } catch {
    return 0;
  }
}

function write(key: string, value: string) {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // storage blocked
  }
}

/**
 * Mounted once in the admin layout (signed-in pages only). Inside the DamTech
 * Ops app it registers the phone once per session and pushes the updates feed
 * to the widget when the app opens or comes back to the front, at most once
 * every five minutes (the v2 widgets also fetch their own data). In a browser
 * it does nothing.
 */
export function MobileAppBridge() {
  useEffect(() => {
    if (!isInApp()) return;
    if (!readNumber(REGISTERED_KEY)) {
      void registerPhone(registerMobileDevice).then((ok) => {
        if (ok) write(REGISTERED_KEY, "1");
      });
    }
    const feed = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - readNumber(FEED_AT_KEY) < FEED_EVERY_MS) return;
      write(FEED_AT_KEY, String(Date.now()));
      void loadWidgetFeedAction()
        .then(refreshWidget)
        .catch(() => {});
    };
    feed();
    document.addEventListener("visibilitychange", feed);
    return () => document.removeEventListener("visibilitychange", feed);
  }, []);

  return null;
}

/** Clears the once-per-session flags so the next login registers the phone again. */
export function forgetPhoneRegistration() {
  try {
    window.sessionStorage.removeItem(REGISTERED_KEY);
    window.sessionStorage.removeItem(FEED_AT_KEY);
  } catch {
    // ignore
  }
}
