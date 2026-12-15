/**
 * Index-hygiene guards: sitemap.xml, robots.txt, llms.txt and page robots
 * metadata must agree. Built from the same data the routes use (no server):
 *   - sitemap: buildSitemap() from lib/sitemap.ts (app/sitemap.ts)
 *   - robots:  app/robots.ts
 *   - llms:    GET() from app/llms.txt/route.ts
 *   - noindex: PAGE_SEO noIndex entries, app page files that set
 *              `noIndex: true` / `index: false`, and quote-only PVC liner
 *              SKUs (app/pvc-tank-liners/[sku] sets noIndex: !online).
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { register } from "node:module";
import { dirname, join, relative, sep } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
register(pathToFileURL(join(ROOT, "lib/test-support/ts-alias-hooks.mjs")).href);

const { buildSitemap } = await import("./sitemap.ts");
const { PAGE_SEO } = await import("./pages.ts");
const { isPvcLinerSoldOnline, PVC_LINERS, pvcLinerProductPath } = await import("./shop/pvc-liners.ts");
const robots = (await import("../app/robots.ts")).default;
const { GET: llmsGet } = await import("../app/llms.txt/route.ts");

/** "/a/b" for any absolute URL or path, with a trailing slash. */
function toPath(urlOrPath: string): string {
  const path = urlOrPath.replace(/^https?:\/\/[^/]+/, "") || "/";
  return path.endsWith("/") ? path : `${path}/`;
}

const sitemapPaths = buildSitemap().map((entry: { url: string }) => toPath(entry.url));

const llmsText: string = await llmsGet().text();
const llmsPaths = [...llmsText.matchAll(/\]\((https?:\/\/[^)\s]+)\)/g)].map((m) => toPath(m[1]));

const robotsRules = robots().rules;
const disallowRules = (Array.isArray(robotsRules) ? robotsRules : [robotsRules])
  .filter((rule: { userAgent?: string | string[] }) =>
    [rule.userAgent].flat().some((agent) => agent === "*" || agent === "Googlebot"),
  )
  .flatMap((rule: { disallow?: string | string[] }) => [rule.disallow ?? []].flat());

function disallowedBy(path: string): string | undefined {
  return disallowRules.find((rule: string) => rule !== "" && (path.startsWith(rule) || toPath(rule) === path));
}

/** Route patterns of app page files that hard-code noindex robots metadata. */
function noindexPageRoutes(): { file: string; pattern: RegExp }[] {
  const found: { file: string; pattern: RegExp }[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) {
        if (name !== "admin" && name !== "api") walk(full);
      } else if (name === "page.tsx" || name === "page.ts") {
        const source = readFileSync(full, "utf8");
        if (!/noIndex:\s*true|\bindex:\s*false/.test(source)) continue;
        const segments = relative(join(ROOT, "app"), dirname(full))
          .split(sep)
          .filter((s) => s !== "" && !/^\(.*\)$/.test(s))
          .map((s) =>
            s.startsWith("[...") || s.startsWith("[[...")
              ? ".+"
              : s.startsWith("[")
                ? "[^/]+"
                : s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
          );
        const body = segments.length ? `/${segments.join("/")}/` : "/";
        found.push({ file: relative(ROOT, full), pattern: new RegExp(`^${body}$`) });
      }
    }
  };
  walk(join(ROOT, "app"));
  return found;
}

const noindexRoutes = noindexPageRoutes();
const pageSeoNoindex = Object.values(PAGE_SEO as Record<string, { path: string; noIndex?: boolean }>)
  .filter((entry) => entry.noIndex)
  .map((entry) => toPath(entry.path));
const quoteOnlySkuPaths = new Set(
  PVC_LINERS.filter((liner: unknown) => !isPvcLinerSoldOnline(liner)).map((liner: unknown) =>
    toPath(pvcLinerProductPath(liner)),
  ),
);
const onlineSkuPaths = PVC_LINERS.filter((liner: unknown) => isPvcLinerSoldOnline(liner)).map(
  (liner: unknown) => toPath(pvcLinerProductPath(liner)),
);

function noindexReason(path: string): string | undefined {
  if (quoteOnlySkuPaths.has(path)) return "quote-only PVC liner SKU (noIndex: !online)";
  if (pageSeoNoindex.includes(path)) return "PAGE_SEO noIndex";
  const route = noindexRoutes.find(({ pattern }) => pattern.test(path));
  return route ? `noindex metadata in ${route.file}` : undefined;
}

describe("regional contact details", () => {
  it("uses the matching service-area line on every office schema", async () => {
    const { OFFICES } = await import("./site.ts");
    const { createOfficeLocalBusinessSchemas } = await import("./seo.ts");
    for (const office of OFFICES) {
      const schemas = createOfficeLocalBusinessSchemas({ officeIds: [office.id] });
      assert.equal(schemas.length, 1);
      assert.equal(schemas[0].telephone, office.phone.replace(/\s/g, ""));
    }
  });
});

describe("seo guards: data sources load", () => {
  it("reads non-empty sitemap, llms.txt and robots data", () => {
    assert.ok(sitemapPaths.length > 50, `sitemap has ${sitemapPaths.length} URLs`);
    assert.ok(llmsPaths.length > 20, `llms.txt links ${llmsPaths.length} URLs`);
    assert.ok(disallowRules.length > 0, "robots.txt has Disallow rules");
  });

  it("finds the known noindex sources, so the checks below are not vacuous", () => {
    const files = noindexRoutes.map((r) => r.file.split(sep).join("/"));
    assert.ok(files.includes("app/thank-you/page.tsx"), "thank-you page is detected as noindex");
    assert.ok(pageSeoNoindex.includes("/category/dam-liner-guides/"), "PAGE_SEO category entry is noindex");
    assert.ok(quoteOnlySkuPaths.size > 0, "there are quote-only PVC liner sizes");
    assert.ok(onlineSkuPaths.length > 0, "there are PVC liner sizes sold online");
  });
});

describe("seo guards: sitemap", () => {
  it("has no duplicate URLs", () => {
    assert.equal(new Set(sitemapPaths).size, sitemapPaths.length);
  });

  it("lists no URL with noindex robots metadata", () => {
    const bad = sitemapPaths
      .map((path: string) => [path, noindexReason(path)])
      .filter(([, reason]: [string, string | undefined]) => reason);
    assert.deepEqual(bad, []);
  });

  it("lists no URL that robots.txt disallows", () => {
    const bad = sitemapPaths
      .map((path: string) => [path, disallowedBy(path)])
      .filter(([, rule]: [string, string | undefined]) => rule);
    assert.deepEqual(bad, []);
  });
});

describe("seo guards: llms.txt", () => {
  it("links only URLs that are in the sitemap", () => {
    const sitemap = new Set(sitemapPaths);
    assert.deepEqual(llmsPaths.filter((path) => !sitemap.has(path)), []);
  });

  it("links no URL with noindex robots metadata", () => {
    const bad = llmsPaths
      .map((path) => [path, noindexReason(path)])
      .filter(([, reason]) => reason);
    assert.deepEqual(bad, []);
  });
});

describe("seo guards: PVC liner SKUs", () => {
  it("keeps quote-only sizes out of the sitemap", () => {
    assert.deepEqual(sitemapPaths.filter((path: string) => quoteOnlySkuPaths.has(path)), []);
  });

  it("keeps quote-only sizes out of llms.txt", () => {
    assert.deepEqual(llmsPaths.filter((path) => quoteOnlySkuPaths.has(path)), []);
  });

  it("lists every size sold online in the sitemap", () => {
    const sitemap = new Set(sitemapPaths);
    assert.deepEqual(onlineSkuPaths.filter((path: string) => !sitemap.has(path)), []);
  });
});
