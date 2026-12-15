"use client";

import { SpeedInsights } from "@vercel/speed-insights/next";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  allows, clearDeclinedData, CONSENT_KEY, revoked, savedChoice, type Choice,
} from "@/lib/analytics/consent";
import { isTrackablePath } from "@/lib/analytics/private-paths";
import { Analytics } from "./Analytics";
import { SiteTracking } from "./SiteTracking";
import "./tracking-consent.css";

function openSettings() {
  const dialog = document.getElementById("dt-cookie-choices");
  if (dialog instanceof HTMLDialogElement && !dialog.open) dialog.showModal();
}

export function CookieSettings() {
  const pathname = usePathname();
  if (!isTrackablePath(pathname)) return null;
  return (
    <button className="dt-cookie-settings" type="button" aria-haspopup="dialog" onClick={openSettings}>
      Cookie settings
    </button>
  );
}

/** Leave all three hero actions reachable on short home screens. */
function CookieNotice({ choose }: { choose: (choice: Choice) => void }) {
  const ref = useRef<HTMLElement>(null);
  const pathname = usePathname();
  useEffect(() => {
    const notice = ref.current;
    if (!notice) return;
    const actions = document.querySelector(".dt-hero__services");
    const root = document.documentElement;
    function checkOverlap() {
      if (!notice) return;
      const area = actions?.getBoundingClientRect();
      const obscured = !!area && area.bottom > notice.getBoundingClientRect().top;
      notice.toggleAttribute("data-obstructs", obscured);
    }
    const resize = new ResizeObserver(() => {
      root.style.setProperty("--dt-notice-space", notice.offsetHeight + 24 + "px");
      checkOverlap();
    });
    resize.observe(notice);
    if (actions) {
      resize.observe(actions);
      window.addEventListener("scroll", checkOverlap, { passive: true });
      window.addEventListener("resize", checkOverlap);
    }
    return () => {
      resize.disconnect();
      window.removeEventListener("scroll", checkOverlap);
      window.removeEventListener("resize", checkOverlap);
      root.style.removeProperty("--dt-notice-space");
    };
  }, [pathname]);

  return (
    <aside ref={ref} className="dt-cookie-notice" aria-label="Optional cookies">
      <p>
        Optional cookies help us measure visits and advertising.{" "}
        <button type="button" aria-haspopup="dialog" onClick={openSettings}>Cookie settings</button>
      </p>
      <div className="dt-cookie-actions">
        <button type="button" onClick={() => choose("essential")}>Reject optional</button>
        <button type="button" onClick={() => choose("all")}>Accept all</button>
      </div>
    </aside>
  );
}

function CookiePreferences() {
  // undefined is the server and initial hydration state. null means no choice yet.
  const [choice, setChoice] = useState<Choice | null>();
  const [storageBlocked, setStorageBlocked] = useState(false);

  useEffect(() => {
    function sync() {
      const next = savedChoice();
      clearDeclinedData(next);
      if (revoked(choice ?? null, next)) {
        // Unmounting a script does not stop its previously installed listeners.
        window.location.reload();
        return;
      }
      setChoice(next);
    }
    function onStorage(event: StorageEvent) {
      if (!event.key || event.key === CONSENT_KEY) sync();
    }
    if (choice === undefined) sync();
    window.addEventListener("storage", onStorage);
    window.addEventListener("pageshow", sync);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pageshow", sync);
    };
  }, [choice]);

  const analytics = allows(choice ?? null, "analytics");
  const marketing = allows(choice ?? null, "marketing");

  function choose(next: Choice) {
    let saved = false;
    try {
      window.localStorage.setItem(CONSENT_KEY, next);
      saved = true;
    } catch {
      // A blocked storage API must never imply permission.
      next = "essential";
      try {
        window.localStorage.removeItem(CONSENT_KEY);
      } catch {
        // Storage is disabled.
      }
    }
    setStorageBlocked(!saved);
    clearDeclinedData(next);
    if (revoked(choice ?? null, next)) {
      window.location.reload();
      return;
    }
    setChoice(next);
    const dialog = document.getElementById("dt-cookie-choices");
    if (dialog instanceof HTMLDialogElement) dialog.close();
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const stats = fields.has("analytics");
    const ads = fields.has("marketing");
    choose(stats && ads ? "all" : stats ? "analytics" : ads ? "marketing" : "essential");
  }

  if (choice === undefined) return null;
  return (
    <>
      {choice === null && <CookieNotice choose={choose} />}
      <dialog
        id="dt-cookie-choices"
        className="dt-cookie-dialog"
        aria-labelledby="dt-cookie-title"
        onClose={event => event.currentTarget.querySelector("form")?.reset()}
      >
        <form key={choice ?? "new"} onSubmit={onSubmit}>
          <strong id="dt-cookie-title">Cookie settings</strong>
          <p>
            Essential storage keeps the site working and remembers your choice
            in this browser. Change it any time in the footer.{" "}
            <a href="/privacy/">Privacy policy</a>
          </p>
          <label>
            <input type="checkbox" name="analytics" defaultChecked={analytics} />
            <span><strong>Analytics</strong>
              Google Tag Manager, Google Analytics and Vercel Speed Insights measure visits and site performance.
            </span>
          </label>
          <label>
            <input type="checkbox" name="marketing" defaultChecked={marketing} />
            <span><strong>Marketing</strong>
              Meta Pixel measures advertising. Campaign details and the page that brought you here can be included with your enquiry.
            </span>
          </label>
          {storageBlocked && <p role="status">Storage is blocked. Optional tracking stays off.</p>}
          {(analytics || marketing) && <p>Turning off an active choice reloads the site in open tabs. Save any unfinished forms first.</p>}
          <div className="dt-cookie-actions">
            <button type="button" onClick={() => choose("essential")}>Reject optional</button>
            <button type="submit">Save choices</button>
          </div>
          <button type="button" onClick={event => event.currentTarget.closest("dialog")?.close()}>
            Cancel
          </button>
        </form>
      </dialog>
      {(analytics || marketing) && (
        <>
          <Analytics analytics={analytics} marketing={marketing} />
          <SiteTracking marketing={marketing} />
        </>
      )}
      {analytics && <SpeedInsights />}
    </>
  );
}

export function TrackingGate() {
  const pathname = usePathname();
  return isTrackablePath(pathname) ? <CookiePreferences /> : null;
}
