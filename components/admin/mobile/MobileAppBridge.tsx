"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { isInApp, refreshWidget, registerPhone } from "@/lib/mobile/app-bridge";
import { loadWidgetFeedAction, registerMobileDevice } from "@/app/admin/mobile-actions";

const REGISTERED_KEY = "damtech-ops-registered";

/**
 * Mounted once in the admin layout (signed-in pages only). Inside the DamTech
 * Ops app it registers the phone once per session and refreshes the home
 * screen widget on every page; in a browser it does nothing.
 */
export function MobileAppBridge() {
  const pathname = usePathname();

  useEffect(() => {
    if (!isInApp()) return;
    let registered = false;
    try {
      registered = window.sessionStorage.getItem(REGISTERED_KEY) === "1";
    } catch {
      // storage blocked: register again, it is an upsert
    }
    if (!registered) {
      void registerPhone(registerMobileDevice).then(() => {
        try {
          window.sessionStorage.setItem(REGISTERED_KEY, "1");
        } catch {
          // ignore
        }
      });
    }
  }, []);

  useEffect(() => {
    if (!isInApp()) return;
    void loadWidgetFeedAction()
      .then(refreshWidget)
      .catch(() => {});
  }, [pathname]);

  return null;
}

/** Clears the once-per-session flag so the next login registers the phone again. */
export function forgetPhoneRegistration() {
  try {
    window.sessionStorage.removeItem(REGISTERED_KEY);
  } catch {
    // ignore
  }
}
