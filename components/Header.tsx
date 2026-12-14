"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { DamtechLogo } from "@/components/DamtechLogo";
import { MobileNav } from "@/components/MobileNav";
import { isNavItemActive, ServicesNavDropdown } from "@/components/ServicesNavDropdown";
import { HEADER_NAV_ITEMS, OFFICES, phoneTel, siteConfig, whatsAppUrl } from "@/lib/site";

/** Gauteng service-area line (lib/site.ts OFFICES), shown next to the main number. */
const GAUTENG_PHONE = OFFICES.find((office) => office.id === "pretoria")?.phone ?? null;

function PhoneIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5" aria-hidden>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"
      />
    </svg>
  );
}

function ChatIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5" aria-hidden>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4 20l1.4-4.2A8 8 0 1 1 8.6 19L4 20Z"
      />
    </svg>
  );
}

const SCROLL_DELTA = 12;
const REVEAL_AT_TOP_PX = 120;
const SCROLLED_AT_PX = 8;
const HIDE_AFTER_PX = 56;
const REVEAL_AFTER_PX = 28;
const HIDE_MIN_Y = 180;

type ScrollHeaderState = {
  visible: boolean;
  scrolled: boolean;
};

const EMPTY_SCROLL: ScrollHeaderState = { visible: true, scrolled: false };

let scrollState: ScrollHeaderState = EMPTY_SCROLL;
const scrollListeners = new Set<() => void>();
let scrollAttached = false;
let lastScrollY = 0;
let scrollAccumulator = 0;
let ticking = false;

function emitScroll() {
  for (const listener of scrollListeners) listener();
}

function attachScrollIfNeeded() {
  if (scrollAttached || typeof window === "undefined") return;
  scrollAttached = true;
  lastScrollY = window.scrollY;
  scrollState = {
    visible: true,
    scrolled: window.scrollY > SCROLLED_AT_PX,
  };

  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(() => {
      const currentY = window.scrollY;
      const delta = currentY - lastScrollY;
      if (Math.abs(delta) < 2) {
        ticking = false;
        return;
      }

      let visible = scrollState.visible;
      if (currentY <= REVEAL_AT_TOP_PX) {
        visible = true;
        scrollAccumulator = 0;
      } else if (delta > SCROLL_DELTA) {
        scrollAccumulator =
          scrollAccumulator >= 0 ? scrollAccumulator + delta : delta;
        if (currentY >= HIDE_MIN_Y && scrollAccumulator >= HIDE_AFTER_PX) {
          visible = false;
          scrollAccumulator = 0;
        }
      } else if (delta < -SCROLL_DELTA) {
        scrollAccumulator =
          scrollAccumulator <= 0 ? scrollAccumulator + delta : delta;
        if (Math.abs(scrollAccumulator) >= REVEAL_AFTER_PX) {
          visible = true;
          scrollAccumulator = 0;
        }
      }

      scrollState = {
        visible,
        scrolled: currentY > SCROLLED_AT_PX,
      };
      lastScrollY = currentY;
      ticking = false;
      emitScroll();
    });
  };

  window.addEventListener("scroll", onScroll, { passive: true });
}

function subscribeScroll(listener: () => void) {
  attachScrollIfNeeded();
  scrollListeners.add(listener);
  return () => {
    scrollListeners.delete(listener);
  };
}

function getScrollSnapshot(): ScrollHeaderState {
  attachScrollIfNeeded();
  return scrollState;
}

function getServerScrollSnapshot(): ScrollHeaderState {
  return EMPTY_SCROLL;
}

export function Header() {
  const pathname = usePathname();
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const headerRef = useRef<HTMLElement>(null);
  const { visible, scrolled } = useSyncExternalStore(
    subscribeScroll,
    getScrollSnapshot,
    getServerScrollSnapshot,
  );
  // Homepage opens with a full-bleed photograph: the bar starts transparent over it.
  const overlay = pathname === "/" && !scrolled;

  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;

    const setHeaderHeightVar = () => {
      document.documentElement.style.setProperty(
        "--header-height",
        `${header.offsetHeight}px`,
      );
    };

    setHeaderHeightVar();
    const resizeObserver = new ResizeObserver(setHeaderHeightVar);
    resizeObserver.observe(header);
    return () => resizeObserver.disconnect();
  }, []);

  return (
    <header
      ref={headerRef}
      className={`site-header fixed inset-x-0 top-0 z-50 border-b transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none ${
        visible ? "translate-y-0" : "-translate-y-full"
      } ${scrolled ? "site-header--scrolled" : ""} ${overlay ? "site-header--overlay" : ""}`}
    >
      <div className="site-header__strip" data-track-location="header_strip">
        <div className="site-shell site-header__strip-inner">
          <a href={`tel:${phoneTel}`} className="site-header__strip-link">
            <PhoneIcon />
            {siteConfig.phone}
          </a>
          {GAUTENG_PHONE ? (
            <a
              href={`tel:${GAUTENG_PHONE.replace(/\s/g, "")}`}
              className="site-header__strip-link"
            >
              <span className="site-header__strip-label">Gauteng</span>
              {GAUTENG_PHONE}
            </a>
          ) : null}
          <a
            href={whatsAppUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="site-header__strip-link"
          >
            <ChatIcon />
            WhatsApp
          </a>
        </div>
      </div>
      <div className="site-shell site-header__inner">
        <Link href="/" className="site-header__brand group">
          <DamtechLogo size={38} className="site-header__logo" />
          <span className="site-header__brand-text">
            <span className="site-header__brand-title">Damtech</span>
            <span className="site-header__brand-subtitle">
              Dam linings &amp; waterproofing
            </span>
          </span>
        </Link>

        <nav className="site-header__nav hidden lg:flex" aria-label="Main">
          {HEADER_NAV_ITEMS.map((item) => {
            if (item.type === "dropdown") {
              return (
                <ServicesNavDropdown
                  key={item.label}
                  item={item}
                  pathname={pathname}
                  open={activeMenu === item.href}
                  onOpenChange={next => setActiveMenu(current =>
                    next ? item.href : current === item.href ? null : current
                  )}
                />
              );
            }

            const active = isNavItemActive(item, pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`site-header__nav-link${active ? " site-header__nav-link--active" : ""}`}
                aria-current={active ? "page" : undefined}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="site-header__actions">
          <a className="site-header__icon-link dt-phone-fallback" href={`tel:${phoneTel}`}
            aria-label={`Call Damtech on ${siteConfig.phone}`}>
            <PhoneIcon />
          </a>
          <button className="site-header__icon-link dt-phone-trigger" type="button"
            aria-label="Choose a Damtech number to call" popoverTarget="regional-phones">
            <PhoneIcon />
          </button>
          <div id="regional-phones" popover="auto" className="dt-phones">
            <a href={`tel:${phoneTel}`}>Western Cape <strong>{siteConfig.phone}</strong></a>
            {GAUTENG_PHONE && (
              <a href={`tel:${GAUTENG_PHONE.replace(/\s/g, "")}`}>
                Gauteng <strong>{GAUTENG_PHONE}</strong>
              </a>
            )}
          </div>
          <a
            href={whatsAppUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="site-header__icon-link"
            aria-label="WhatsApp Damtech (opens WhatsApp)"
          >
            <ChatIcon />
          </a>
          <Link href="/quote/" className="site-header__cta">
            Request a Quote
          </Link>
          <MobileNav />
        </div>
      </div>
    </header>
  );
}
