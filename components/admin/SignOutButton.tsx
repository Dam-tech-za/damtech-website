"use client";

import { useTransition } from "react";
import { signOutWithApp } from "@/components/admin/mobile/sign-out";
import { AdminButton } from "@/components/admin/ui";

export function SignOutButton() {
  const [pending, startTransition] = useTransition();

  return (
    <AdminButton
      variant="secondary"
      className="admin-sign-out"
      disabled={pending}
      onClick={() => startTransition(() => signOutWithApp())}
    >
      {pending ? "Signing out…" : "Sign out"}
    </AdminButton>
  );
}
