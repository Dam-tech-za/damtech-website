import type { Metadata, Viewport } from "next";
// Admin CSS lives here (not app/globals.css) so public pages never load it.
import "@/styles/admin-theme.css";
import "@/styles/admin-layout.css";
import "@/styles/quote-templates.css";
import "@/styles/admin-reservoir-boq.css";
import "@/styles/admin-mobile-app.css";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AdminShell } from "@/components/admin/layout";
import { MobileAppBridge } from "@/components/admin/mobile/MobileAppBridge";
import { canPerform, getNavItemsForRole } from "@/lib/auth/permissions";
import { getAttentionItems } from "@/lib/admin/dashboard/get-attention";
import { getNavBadges } from "@/lib/admin/nav-badges";
import {
  getAdminSession,
  getCurrentAdmin,
  getCurrentUser,
} from "@/lib/auth/get-current-user";

export const dynamic = "force-dynamic";

// Admin only: let the page use the whole phone screen (DamTech Ops app) and pad
// the bottom bar with env(safe-area-inset-bottom) instead.
export const viewport: Viewport = { viewportFit: "cover" };

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
  title: {
    default: "Damtech Administration",
    template: "%s | Damtech Admin",
  },
};

// Rendered without the admin shell. reset-password still needs the session
// created by the emailed link (checked in proxy.ts and the page).
const PUBLIC_ADMIN_PREFIXES = [
  "/admin/login",
  "/admin/mfa",
  "/admin/unauthorised",
  "/admin/forgot-password",
  "/admin/reset-password",
];

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const headerList = await headers();
  const pathname =
    headerList.get("x-damtech-pathname") ||
    headerList.get("next-url") ||
    "/admin/";

  const isPublicAdminPage = PUBLIC_ADMIN_PREFIXES.some(
    (prefix) =>
      pathname === prefix ||
      pathname === `${prefix}/` ||
      pathname.startsWith(`${prefix}/`),
  );

  if (isPublicAdminPage) {
    return <div className="admin-public">{children}</div>;
  }

  const admin = await getCurrentAdmin();
  if (!admin) {
    if (await getAdminSession()) {
      redirect("/admin/mfa/");
    }
    const user = await getCurrentUser();
    if (!user) {
      redirect("/admin/login/");
    }
    redirect("/admin/unauthorised/");
  }

  const role = admin.profile.role;
  const [badges, notifications] = await Promise.all([
    getNavBadges(role),
    getAttentionItems(role),
  ]);
  // "+ New": only things this role can create, and only pages that exist.
  const newItems = [
    { href: "/quote/", label: "Enquiry", hint: "Log a phone or walk-in enquiry on the quote form" },
    ...(canPerform(role, "manageOperations")
      ? [{ href: "/admin/operations/projects/?add=1", label: "Project", hint: "Adds a blank row on the board — type a name and press Enter" }]
      : []),
    ...(canPerform(role, "manageCustomers")
      ? [{ href: "/admin/customers/?new=1#add-customer", label: "Customer", hint: "Name, contact details and addresses" }]
      : []),
  ];

  return (
    <AdminShell
      profile={admin.profile}
      navItems={getNavItemsForRole(role)}
      badges={badges}
      newItems={newItems}
      notifications={notifications}
    >
      <MobileAppBridge />
      {children}
    </AdminShell>
  );
}
