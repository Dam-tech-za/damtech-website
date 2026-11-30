"use client";

import { signOutAction } from "@/app/admin/actions";
import { revokeMobileDevice } from "@/app/admin/mobile-actions";
import { appSignOut } from "@/lib/mobile/app-bridge";
import { forgetPhoneRegistration } from "./MobileAppBridge";

/** Sign out; inside the DamTech Ops app first stop pushes to the phone and clear the widget. */
export async function signOutWithApp() {
  forgetPhoneRegistration();
  await appSignOut(revokeMobileDevice);
  await signOutAction();
}
