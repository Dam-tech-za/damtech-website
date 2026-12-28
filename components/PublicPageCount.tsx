"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { isPublicPage } from "@/lib/analytics/view-policy";
import { CANONICAL_ORIGIN } from "@/lib/site-url";

export function PublicPageCount({ pages }: { pages: readonly string[] }) {
  const path = usePathname();
  const counted = useRef<string | null>(null);
  useEffect(() => {
    if (!isPublicPage(path, pages) || location.origin !== CANONICAL_ORIGIN) {
      counted.current = null;
      return;
    }
    function record() {
      if (document.visibilityState !== "visible" || counted.current === path || location.pathname !== path) return;
      counted.current = path;
      void fetch("/api/public-view/", {
        method: "POST", mode: "same-origin", credentials: "omit", referrerPolicy: "no-referrer",
        headers: { "X-Public-Page": path }, keepalive: true, redirect: "error",
      }).catch(() => {});
    }
    record();
    document.addEventListener("visibilitychange", record);
    return () => document.removeEventListener("visibilitychange", record);
  }, [path, pages]);
  return null;
}
