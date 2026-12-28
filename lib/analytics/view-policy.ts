import { isTrackablePath } from "./private-paths.ts";

export function isPublicPage(path: string | null, pages: readonly string[]): path is string {
  return !!path && path.length <= 200 && /^\/[a-z0-9/-]*$/.test(path) &&
    isTrackablePath(path) && !/^\/(?:order|checkout|thank-you|quote\/success)(?:\/|$)/.test(path) &&
    !path.includes("/checkout/") && pages.includes(path);
}

export function eligibleView(headers: Headers, origin: string, pages: readonly string[]) {
  const path = headers.get("x-public-page");
  if (headers.get("origin") !== origin || headers.get("sec-fetch-site") !== "same-origin" ||
      headers.has("cookie") || headers.has("referer") || headers.has("authorization") ||
      /bot|crawler|spider|lighthouse|pagespeed|headlesschrome|preview/i.test(headers.get("user-agent") ?? "") ||
      !isPublicPage(path, pages)) return null;
  return path;
}
