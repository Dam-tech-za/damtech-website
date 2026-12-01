import Link from "next/link";
import type { AdminNavItem } from "@/lib/auth/types";
import type { AdminSectionId } from "@/lib/admin/navigation";
import { NavIcon } from "./AdminSidebar";

/**
 * Phones and the DamTech Ops app: Today · Projects · Calendar · Alerts · More
 * along the bottom ("More" opens the full menu, which keeps the website-style
 * pages). Tap targets are at least 44 px.
 */
const TABS = [
  { id: "today", label: "Today", href: "/admin/today/", match: ["/admin/today"] },
  { id: "projects", label: "Projects", href: "/admin/operations/projects/", match: ["/admin/operations/projects"] },
  { id: "calendar", label: "Calendar", href: "/admin/operations/calendar/", match: ["/admin/operations/calendar"] },
  { id: "alerts", label: "Alerts", href: "/admin/alerts/", match: ["/admin/alerts"] },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function activeTab(pathname: string): TabId | null {
  return TABS.find((t) => t.match.some((m) => pathname === m || pathname.startsWith(`${m}/`)))?.id ?? null;
}

export function AdminBottomBar({
  items,
  pathname,
  badges = {},
  menuToggleId = "admin-mobile-nav-toggle",
}: {
  items: AdminNavItem[];
  pathname: string;
  badges?: Partial<Record<AdminSectionId, number>>;
  menuToggleId?: string;
}) {
  const active = activeTab(pathname);
  const canCalendar = items.some((i) => i.id === "ops-calendar");
  const tabs = TABS.filter((t) => t.id !== "calendar" || canCalendar);
  return (
    <nav className="admin-bottom-bar" aria-label="Main sections">
      {tabs.map((tab) => {
        const badge = tab.id === "projects" ? badges.projects : undefined;
        return (
          <Link
            key={tab.id}
            href={tab.href}
            className={`admin-bottom-bar__item${tab.id === active ? " is-active" : ""}`}
            aria-current={tab.id === active ? "page" : undefined}
          >
            <span className="admin-bottom-bar__icon">
              <NavIcon id={tab.id === "projects" ? "projects" : tab.id} />
              {badge ? <span className="admin-bottom-bar__badge">{badge > 99 ? "99+" : badge}</span> : null}
            </span>
            <span>{tab.label}</span>
          </Link>
        );
      })}
      <label htmlFor={menuToggleId} className={`admin-bottom-bar__item${active === null ? " is-active" : ""}`}>
        <span className="admin-bottom-bar__icon">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
            <circle cx="6" cy="12" r="1.6" fill="currentColor" />
            <circle cx="12" cy="12" r="1.6" fill="currentColor" />
            <circle cx="18" cy="12" r="1.6" fill="currentColor" />
          </svg>
        </span>
        <span>More</span>
      </label>
    </nav>
  );
}
