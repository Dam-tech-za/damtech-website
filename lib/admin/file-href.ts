/**
 * File downloads (CSV templates, guides) must render as plain anchors in the
 * admin: next/link prefetches its href as a page, and a prefetch of a file
 * route never settles, so the page never finishes loading.
 */
export function isFileHref(href: string): boolean {
  return /\.(csv|md|pdf|xlsx|json|txt)\/?(?:[?#]|$)/i.test(href);
}
