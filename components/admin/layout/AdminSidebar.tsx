import Link from "next/link";
import type { AdminNavItem, AdminNavItemId } from "@/lib/auth/types";
import { activeSectionId, visibleSections, type AdminSectionId, type VisibleSection } from "@/lib/admin/navigation";

type AdminSidebarProps = {
  items: AdminNavItem[];
  pathname: string;
  /** Counts of things needing action, shown as a badge on the section. */
  badges?: Partial<Record<AdminSectionId, number>>;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
};

type IconId = AdminNavItemId | "projects" | "money" | "shop" | "courier" | "today" | "calendar" | "alerts";

const SECTION_ICON: Record<AdminSectionId, IconId> = {
  overview: "dashboard",
  enquiries: "rfqs",
  shop: "shop",
  "courier-quotes": "courier",
  projects: "projects",
  customers: "customers",
  money: "money",
  archive: "quotes",
  settings: "settings",
  "install-app": "install-app",
};

export function NavIcon({ id }: { id: IconId }) {
  const common = {
    viewBox: "0 0 24 24",
    width: 18,
    height: 18,
    fill: "none",
    "aria-hidden": true as const,
  };
  switch (id) {
    case "dashboard":
      return (
        <svg {...common}>
          <path d="M4 4h7v7H4V4Zm9 0h7v5h-7V4ZM4 13h7v7H4v-7Zm9 3h7v4h-7v-4Z" stroke="currentColor" strokeWidth="1.7" />
        </svg>
      );
    case "projects":
      return (
        <svg {...common}>
          <rect x="4" y="5" width="16" height="14" rx="2" stroke="currentColor" strokeWidth="1.7" />
          <path d="M9 5v14M4 10h5" stroke="currentColor" strokeWidth="1.7" />
        </svg>
      );
    case "money":
      return (
        <svg {...common}>
          <rect x="3" y="6" width="18" height="12" rx="2" stroke="currentColor" strokeWidth="1.7" />
          <circle cx="12" cy="12" r="2.5" stroke="currentColor" strokeWidth="1.7" />
        </svg>
      );
    case "rfqs":
      return (
        <svg {...common}>
          <path d="M6 4h12v16H6V4Z" stroke="currentColor" strokeWidth="1.7" />
          <path d="M9 8h6M9 12h6M9 16h4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case "quotes":
      return (
        <svg {...common}>
          <path d="M7 3h8l4 4v14H7V3Z" stroke="currentColor" strokeWidth="1.7" />
          <path d="M15 3v4h4M10 13h6M10 17h4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case "shop":
      return (
        <svg {...common}>
          <path d="M4 8l8-4 8 4v8l-8 4-8-4V8Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
          <path d="M4 8l8 4 8-4M12 12v8" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
        </svg>
      );
    case "courier":
      return (
        <svg {...common}>
          <path d="M3 7h11v9H3V7Zm11 3h4l3 3v3h-7v-6Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
          <circle cx="7" cy="17.5" r="1.8" stroke="currentColor" strokeWidth="1.7" />
          <circle cx="17" cy="17.5" r="1.8" stroke="currentColor" strokeWidth="1.7" />
        </svg>
      );
    case "customers":
      return (
        <svg {...common}>
          <circle cx="9" cy="8" r="3" stroke="currentColor" strokeWidth="1.7" />
          <path d="M4 19c0-2.8 2.2-5 5-5s5 2.2 5 5" stroke="currentColor" strokeWidth="1.7" />
          <circle cx="17" cy="9" r="2.2" stroke="currentColor" strokeWidth="1.7" />
        </svg>
      );
    case "pricing":
      return (
        <svg {...common}>
          <path d="M12 3v18M16.5 7.5c0-1.7-2-3-4.5-3s-4.5 1.3-4.5 3 2 3 4.5 3 4.5 1.3 4.5 3-2 3-4.5 3-4.5-1.3-4.5-3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case "project-templates":
      return (
        <svg {...common}>
          <path d="M5 4h9l5 5v11H5V4Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
          <path d="M14 4v5h5M8 13h8M8 16h5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case "suppliers":
      return (
        <svg {...common}>
          <path d="M4 17h16M6 17V9l6-4 6 4v8" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
        </svg>
      );
    case "settings":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.7" />
          <path d="M12 3.5v2.2M12 18.3v2.2M4.9 6.5l1.6 1.6M17.5 15.9l1.6 1.6M3.5 12h2.2M18.3 12h2.2M4.9 17.5l1.6-1.6M17.5 8.1l1.6-1.6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case "today":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.7" />
          <path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case "calendar":
      return (
        <svg {...common}>
          <rect x="4" y="5.5" width="16" height="14.5" rx="2" stroke="currentColor" strokeWidth="1.7" />
          <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case "alerts":
      return (
        <svg {...common}>
          <path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
          <path d="M10 20.5a2 2 0 0 0 4 0" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case "install-app":
      return (
        <svg {...common}>
          <rect x="7" y="3" width="10" height="18" rx="2" stroke="currentColor" strokeWidth="1.7" />
          <path d="M12 7v6m-2.5-2.5L12 13l2.5-2.5M11 18h2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "audit":
      return (
        <svg {...common}>
          <path d="M8 5h11v14H8V5Z" stroke="currentColor" strokeWidth="1.7" />
          <path d="M5 8h3v11H5V8Zm6 3h5M11 13h5M11 16h3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    default:
      return null;
  }
}

function SidebarLink({
  entry,
  active,
  collapsed,
  badge,
}: {
  entry: VisibleSection;
  active: boolean;
  collapsed: boolean;
  badge?: number;
}) {
  const { section, href } = entry;
  return (
    <li>
      <Link
        href={href}
        className={`admin-sidebar__link${collapsed ? " admin-sidebar__link--icon-only" : ""}${active ? " is-active" : ""}`}
        aria-label={badge ? `${section.label}, ${badge} need action` : section.label}
        aria-current={active ? "page" : undefined}
      >
        <span className="admin-sidebar__link-icon">
          <NavIcon id={SECTION_ICON[section.id]} />
        </span>
        {!collapsed ? (
          <span className="admin-sidebar__link-label">{section.label}</span>
        ) : (
          <span className="admin-sidebar__tooltip">{section.label}</span>
        )}
        {badge ? <span className="admin-sidebar__badge">{badge > 99 ? "99+" : badge}</span> : null}
      </Link>
    </li>
  );
}

function CollapseIcon({ expanded }: { expanded: boolean }) {
  return expanded ? (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden>
      <path
        d="M8 6h11M8 12h11M8 18h7M5 6l-2 2 2 2M5 12l-2 2 2 2"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden>
      <path
        d="M4 6h11M4 12h11M4 18h7M17 6l3 2-3 2M17 12l3 2-3 2"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

export function AdminSidebar({
  items,
  pathname,
  badges = {},
  collapsed = false,
  onToggleCollapse,
}: AdminSidebarProps) {
  const activeId = activeSectionId(pathname, items);
  const sections = visibleSections(items);

  return (
    <aside
      className={`admin-sidebar${collapsed ? " admin-sidebar--collapsed" : ""}`}
      aria-label="Admin navigation"
    >
      <div className="admin-sidebar__brand">
        <span className="admin-sidebar__brand-mark" aria-hidden />
        {!collapsed ? (
          <div>
            <p className="admin-sidebar__brand-kicker">Damtech</p>
            <p className="admin-sidebar__brand-title">Admin</p>
          </div>
        ) : (
          <span className="sr-only">Damtech Administration</span>
        )}
        {onToggleCollapse ? (
          <button
            type="button"
            className="admin-sidebar__collapse-btn"
            onClick={onToggleCollapse}
            aria-pressed={collapsed}
            aria-label={collapsed ? "Expand sidebar navigation" : "Collapse sidebar navigation"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <CollapseIcon expanded={!collapsed} />
            {collapsed ? <span className="sr-only">Expand sidebar</span> : null}
          </button>
        ) : null}
      </div>

      <nav className="admin-sidebar__nav">
        <ul className={collapsed ? "admin-sidebar__icon-rail" : "admin-sidebar__sections"}>
          {sections.map((entry) => (
            <SidebarLink
              key={entry.section.id}
              entry={entry}
              active={entry.section.id === activeId}
              collapsed={collapsed}
              badge={badges[entry.section.id]}
            />
          ))}
        </ul>
      </nav>
    </aside>
  );
}
