import { ATTRIBUTION_STORAGE_KEY } from "./attribution.ts";
import { isTrackablePath } from "./private-paths.ts";

export const CONSENT_KEY = "damtech:consent:v1";
export type Choice = "essential" | "analytics" | "marketing" | "all";
type Category = "analytics" | "marketing";

export function parseChoice(raw: string | null): Choice | null {
  return raw === "essential" || raw === "analytics" || raw === "marketing" || raw === "all"
    ? raw
    : null;
}

export function allows(choice: Choice | null, category: Category): boolean {
  return choice === "all" || choice === category;
}

export function savedChoice(): Choice | null {
  if (typeof window === "undefined") return null;
  try {
    return parseChoice(window.localStorage.getItem(CONSENT_KEY));
  } catch {
    return null;
  }
}

/** Also check direct event callers. Never queue pre-consent events for later replay. */
export function canTrack(category: Category): boolean {
  return typeof window !== "undefined" &&
    isTrackablePath(window.location.pathname) && allows(savedChoice(), category);
}

export function revoked(previous: Choice | null, next: Choice | null) {
  return (allows(previous, "analytics") && !allows(next, "analytics")) ||
    (allows(previous, "marketing") && !allows(next, "marketing"));
}

/** Keep necessary storage intact, including form state and login cookies. */
export function clearDeclinedData(choice: Choice | null) {
  if (!allows(choice, "marketing")) {
    try {
      window.sessionStorage.removeItem(ATTRIBUTION_STORAGE_KEY);
    } catch {
      // Some browsers block storage entirely.
    }
  }
  try {
    const host = window.location.hostname;
    const domains = ["", "; Domain=" + host];
    if (host.endsWith(".dam-tech.co.za")) domains.push("; Domain=dam-tech.co.za");
    for (const pair of document.cookie.split(";")) {
      const name = pair.trim().split("=")[0];
      const analyticsCookie = /^(_ga(_[\w-]+)?|_gid|_gat(_[\w-]+)?)$/.test(name);
      const marketingCookie = /^(_fbp|_fbc|_gcl_[\w-]+)$/.test(name);
      if ((analyticsCookie && !allows(choice, "analytics")) ||
          (marketingCookie && !allows(choice, "marketing"))) {
        for (const domain of domains) {
          document.cookie = name + "=; Max-Age=0; Path=/" + domain;
        }
      }
    }
  } catch {
    // Browsers may also block document.cookie. Loading tags still requires explicit permission.
  }
}
