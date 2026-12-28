import { buildSitemap } from "@/lib/sitemap";

// Share only public paths with the browser, never the server-side sitemap modules.
export const publicPages = buildSitemap().map(({ url }) => new URL(url).pathname);
