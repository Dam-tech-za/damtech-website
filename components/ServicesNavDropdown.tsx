"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import type { HeaderNavItem } from "@/lib/site";

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      className={`h-4 w-4 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
      aria-hidden
    >
      <path strokeLinecap="round" d="m6 9 6 6 6-6" />
    </svg>
  );
}

function isNavItemActive(item: HeaderNavItem, pathname: string): boolean {
  if (item.type === "link") {
    if (item.href === "/") return pathname === "/";
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  }

  const childActive = item.children.some(
    (child) =>
      pathname === child.href || pathname.startsWith(`${child.href}/`),
  );
  const hubActive =
    pathname === item.href || pathname.startsWith(`${item.href}/`);
  return childActive || hubActive;
}

type ServicesNavDropdownProps = {
  item: Extract<HeaderNavItem, { type: "dropdown" }>;
  pathname: string;
};

// Partition the existing navigation source. New destinations stay discoverable.
function navigationGroups(item: ServicesNavDropdownProps["item"]) {
  const groups = item.href === "/services"
    ? [
        { title: "Dam linings", paths: ["/dam-liners", "/hdpe-dam-lining", "/pvc-dam-lining", "/torch-on-dam-lining", "/western-cape-dam-liners"] },
        { title: "Storage & applications", paths: ["/steel-water-storage-tanks", "/reservoir-lining", "/agricultural-water-storage", "/farm-dam-liners", "/mining-dam-liners"] },
        { title: "Repairs & guides", paths: [] },
      ]
    : [
        { title: "Services", paths: ["/roof-waterproofing", "/foundation-waterproofing", "/torch-on-waterproofing"] },
        { title: "Areas & advice", paths: [] },
      ];
  return groups.map(({ title }, index) => ({
    title,
    links: item.children.filter(({ href }) => {
      const match = groups.findIndex(group => group.paths.includes(href));
      return index === (match < 0 ? groups.length - 1 : match);
    }),
  }));
}

export function ServicesNavDropdown({
  item, pathname, open, onOpenChange: setOpen,
}: ServicesNavDropdownProps & {
  open: boolean;
  onOpenChange: (next: boolean) => void;
}) {
  const menuId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const active = isNavItemActive(item, pathname);
  const showHub = item.hubLabel !== null;
  const hubLabel = item.hubLabel ?? `All ${item.label}`;

  const openDropdown = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setOpen(true);
  };

  const closeDropdown = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = setTimeout(() => {
      setOpen(false);
      closeTimerRef.current = null;
    }, 120);
  };

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (containerRef.current?.contains(document.activeElement)) {
          containerRef.current.querySelector("button")?.focus();
        }
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, setOpen]);

  return (
    <div ref={containerRef} className="site-header__dropdown"
      onPointerEnter={event => {
        if (event.pointerType === "mouse") openDropdown();
      }}
      onPointerLeave={event => {
        if (event.pointerType === "mouse" && !event.currentTarget.contains(document.activeElement)) {
          closeDropdown();
        }
      }}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <Link
        href={item.href}
        className={`site-header__nav-link site-header__nav-link--dropdown${active ? " site-header__nav-link--active" : ""}`}
        aria-current={active ? "page" : undefined}
        onClick={() => setOpen(false)}
      >
        {item.label}
      </Link>
      <button
        type="button"
        className="dt-nav-toggle"
        aria-label={`Toggle ${item.label} links`}
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => open ? setOpen(false) : openDropdown()}
      >
        <ChevronIcon open={open} />
      </button>

      <div
        className={`site-header__dropdown-panel${open ? " site-header__dropdown-panel--open" : ""}`}
      >
        <div
          id={menuId}
          className={`site-header__dropdown-menu${open ? " site-header__dropdown-menu--open" : ""}`}
          role="group"
          aria-label={item.label}
        >
          <div className="dt-nav-groups">
            {navigationGroups(item).map(group => (
              <div key={group.title}>
                <span className="dt-nav-label">{group.title}</span>
                <ul className="site-header__dropdown-list">
                  {group.links.map(child => {
                    const current = pathname.replace(/\/$/, "") === child.href;
                    return (
                      <li key={child.href}>
                        <Link href={child.href}
                          className={`site-header__dropdown-link${current ? " site-header__dropdown-link--active" : ""}`}
                          aria-current={current ? "page" : undefined}
                          onClick={() => setOpen(false)}
                        >
                          {child.label}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
          {showHub && <Link href={item.href} onClick={() => setOpen(false)}
            className="site-header__dropdown-link site-header__dropdown-link--hub">
            {hubLabel}
          </Link>}
        </div>
      </div>
    </div>
  );
}

type MobileDropdownNavProps = {
  item: Extract<HeaderNavItem, { type: "dropdown" }>;
  pathname: string;
  onNavigate: () => void;
};

export function MobileDropdownNav({
  item,
  pathname,
  onNavigate,
}: MobileDropdownNavProps) {
  const [expanded, setExpanded] = useState(false);
  const panelId = useId();
  const active = isNavItemActive(item, pathname);
  const showHub = item.hubLabel !== null;
  const hubLabel = item.hubLabel ?? `All ${item.label}`;

  return (
    <li>
      <button
        type="button"
        className={`flex w-full items-center justify-between rounded-lg px-3 py-3 text-base font-medium hover:bg-slate-50 hover:text-water ${
          active ? "text-water" : "text-slate-700"
        }`}
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={() => setExpanded((value) => !value)}
      >
        {item.label}
        <ChevronIcon open={expanded} />
      </button>
      <ul
        id={panelId}
        className={`ml-3 mt-1 space-y-1 border-l border-slate-200 pl-3 ${
          expanded ? "" : "hidden"
        }`}
        hidden={!expanded}
      >
          <li>
            <Link
              href={item.href}
              className="block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-water"
              onClick={onNavigate}
            >
              {showHub ? hubLabel : "All Services"}
            </Link>
          </li>
          {navigationGroups(item).map(group => (
            <li key={group.title}>
              <span className="dt-nav-label">{group.title}</span>
              <ul>
                {group.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="block rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-water"
                      onClick={onNavigate}
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
    </li>
  );
}

/** @deprecated Use MobileDropdownNav */
export const MobileServicesNav = MobileDropdownNav;

export { isNavItemActive };
