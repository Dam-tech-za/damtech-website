"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { AdminNavItem, AdminNavItemId } from "@/lib/auth/types";
import { activeNavItemId, visibleSections } from "@/lib/admin/navigation";
import { appInfo, isInApp, openExternal } from "@/lib/mobile/app-bridge";
import { updateLinkAction } from "@/app/admin/mobile-actions";
import { SignOutButton } from "./SignOutButton";

type AdminMobileNavProps = {
  items: AdminNavItem[];
  pathname: string;
  toggleId?: string;
  account?: { name: string | null; email: string; role: string };
};

/** Already on the bottom bar (Projects, Calendar) or in the account area (app): not repeated in the list. */
const ON_BOTTOM_BAR: AdminNavItemId[] = ["ops-projects", "ops-calendar", "install-app"];

function closeMenu(toggleId: string) {
  const toggle = document.getElementById(toggleId);
  if (toggle instanceof HTMLInputElement) toggle.checked = false;
}

const roleLabel = (role: string) => role.charAt(0).toUpperCase() + role.slice(1);
const initials = (name: string | null, email: string) =>
  (name?.trim() || email).split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");

/** App version and a one-tap update inside the DamTech Ops app; a link to the install page in a browser. */
function AppVersionRow({ onNavigate }: { onNavigate: () => void }) {
  const [info, setInfo] = useState<{ versionName: string; versionCode: number } | null>(null);
  const [state, setState] = useState<"idle" | "checking" | "current" | "error">("idle");

  useEffect(() => {
    if (isInApp()) void appInfo().then(setInfo);
  }, []);

  if (!info) {
    return (
      <Link href="/admin/app/" className="dt-more__row" onClick={onNavigate}>
        <span>Install the phone app</span>
        <span className="dt-more__chev" aria-hidden>›</span>
      </Link>
    );
  }

  const check = async () => {
    setState("checking");
    try {
      const link = await updateLinkAction(info.versionCode);
      if (!link) return setState("current");
      if (!(await openExternal(link.url))) window.location.href = link.url;
      setState("idle");
    } catch {
      setState("error");
    }
  };

  return (
    <div className="dt-more__row">
      <span>
        App {info.versionName}
        <span className="dt-more__sub">
          {state === "current" ? "Up to date" : state === "error" ? "Could not check, try again" : "DamTech Ops"}
        </span>
      </span>
      <button type="button" className="dt-more__btn" onClick={check} disabled={state === "checking"}>
        {state === "checking" ? "Checking…" : "Check for update"}
      </button>
    </div>
  );
}

/**
 * "More" on phones and the app: a bottom sheet with the account area on top, the sections the
 * bottom bar does not already have as fold-open groups, and Sign out pinned at the bottom.
 * Only the middle scrolls (no visible scrollbar); the page behind does not move.
 */
export function AdminMobileNav({ items, pathname, toggleId = "admin-mobile-nav-toggle", account }: AdminMobileNavProps) {
  const activeId = activeNavItemId(pathname, items);
  const close = () => closeMenu(toggleId);

  // The menu lives in the persistent admin layout, so it must close itself
  // after client-side navigation and on Escape.
  useEffect(() => {
    closeMenu(toggleId);
  }, [pathname, toggleId]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") closeMenu(toggleId);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleId]);

  const sections = visibleSections(items)
    .map((s) => ({ ...s, tabs: s.tabs.filter((t) => !ON_BOTTOM_BAR.includes(t.item.id)) }))
    .filter((s) => s.tabs.length > 0);

  return (
    <>
      <input type="checkbox" id={toggleId} className="admin-mobile-nav__toggle" aria-hidden tabIndex={-1} />
      <div className="admin-mobile-nav" role="dialog" aria-modal="true" aria-label="More">
        <label htmlFor={toggleId} className="admin-mobile-nav__backdrop" aria-hidden />
        <div className="admin-mobile-nav__panel dt-more">
          <label htmlFor={toggleId} className="dt-more__handle" aria-label="Close menu" />
          <div className="admin-mobile-nav__top">
            <p className="admin-mobile-nav__title">More</p>
            <label htmlFor={toggleId} className="admin-mobile-nav__close">
              Close
            </label>
          </div>

          <div className="dt-more__scroll">
            {account ? (
              <section className="dt-more__account" aria-label="Signed in">
                <span className="dt-more__avatar" aria-hidden>
                  {initials(account.name, account.email)}
                </span>
                <span className="dt-more__who">
                  <strong>{account.name?.trim() || account.email}</strong>
                  <span className="dt-more__sub">
                    {roleLabel(account.role)} · {account.email}
                  </span>
                </span>
              </section>
            ) : null}

            <div className="dt-more__card">
              <Link href="/admin/app/#notifications" className="dt-more__row" onClick={close}>
                <span>Phone notifications</span>
                <span className="dt-more__chev" aria-hidden>›</span>
              </Link>
              <AppVersionRow onNavigate={close} />
            </div>

            <nav aria-label="Admin sections" className="dt-more__card">
              {sections.map(({ section, tabs }) => {
                const isActive = tabs.some((t) => t.item.id === activeId);
                if (tabs.length === 1) {
                  const { item } = tabs[0]!;
                  return (
                    <Link
                      key={section.id}
                      href={item.href}
                      className={`dt-more__row${isActive ? " is-active" : ""}`}
                      aria-current={isActive ? "page" : undefined}
                      onClick={close}
                    >
                      <span>{section.label}</span>
                      <span className="dt-more__chev" aria-hidden>›</span>
                    </Link>
                  );
                }
                return (
                  <details key={section.id} className="dt-more__group" open={isActive || undefined}>
                    <summary className={`dt-more__row${isActive ? " is-active" : ""}`}>
                      <span>{section.label}</span>
                      <span className="dt-more__fold" aria-hidden>▾</span>
                    </summary>
                    <ul>
                      {tabs.map(({ item, label }) => {
                        const active = item.id === activeId;
                        return (
                          <li key={item.id}>
                            <Link
                              href={item.href}
                              className={`dt-more__sublink${active ? " is-active" : ""}`}
                              aria-current={active ? "page" : undefined}
                              onClick={close}
                            >
                              {label}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </details>
                );
              })}
            </nav>
          </div>

          <div className="admin-mobile-nav__footer dt-more__footer">
            <SignOutButton />
          </div>
        </div>
      </div>
    </>
  );
}
