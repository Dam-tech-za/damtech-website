"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { refreshAppWidgets } from "@/lib/mobile/app-bridge";

const PULL_PX = 70;

/**
 * Pull down at the top of the page to refresh: re-fetches the server data
 * (router.refresh) and, inside the app, asks the home-screen widgets to update.
 * Touch only; on a desktop it is just a wrapper.
 */
export function PullToRefresh({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [pull, setPull] = useState(0);
  const start = useRef<number | null>(null);
  const distance = useRef(0);

  useEffect(() => {
    const onStart = (e: TouchEvent) => {
      start.current = window.scrollY <= 0 ? e.touches[0].clientY : null;
      distance.current = 0;
    };
    const onMove = (e: TouchEvent) => {
      if (start.current === null) return;
      const dy = e.touches[0].clientY - start.current;
      distance.current = dy > 0 ? Math.min(dy, PULL_PX * 1.5) : 0;
      setPull(distance.current);
    };
    const onEnd = () => {
      if (start.current !== null && distance.current >= PULL_PX) {
        startTransition(() => router.refresh());
        void refreshAppWidgets();
      }
      start.current = null;
      distance.current = 0;
      setPull(0);
    };
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
    };
  }, [router]);

  return (
    <div className="dt-ptr">
      <div className="dt-ptr__hint" style={{ height: pending ? 32 : Math.round(pull / 2) }} aria-live="polite">
        {pending ? "Refreshing…" : pull >= PULL_PX ? "Release to refresh" : pull > 10 ? "Pull to refresh" : ""}
      </div>
      {children}
    </div>
  );
}
