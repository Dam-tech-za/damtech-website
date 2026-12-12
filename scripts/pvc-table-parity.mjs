// Proves the PVC liner size tables are unchanged between two builds:
// every link href, link text, aria-label and table cell string must match,
// on /pvc-tank-liners/ and /shop/, at phone and desktop widths. It also
// reports whether each table fits its box without a sideways scroll.
//
//   node scripts/pvc-table-parity.mjs <base-url-before> <base-url-after>
//
// Exits 1 if any link or cell string differs.
import { chromium } from "@playwright/test";

const [before, after] = process.argv.slice(2);
if (!before || !after) {
  console.error("usage: node scripts/pvc-table-parity.mjs <before-url> <after-url>");
  process.exit(2);
}

const routes = ["/pvc-tank-liners/", "/shop/"];
const widths = [360, 390, 1440];
const browser = await chromium.launch(
  process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
);

async function read(base, width, route) {
  const ctx = await browser.newContext({ viewport: { width, height: width > 1000 ? 900 : 844 } });
  ctx.setDefaultTimeout(30000);
  await ctx.route(/googletagmanager|facebook|clarity/, (r) => r.abort());
  const page = await ctx.newPage();
  await page.goto(new URL(route, base).href, { waitUntil: "load" });
  const links = await page.$$eval(".pvc-size-tables a", (as) =>
    as.map((a) => [a.getAttribute("href"), a.textContent, a.getAttribute("aria-label")]),
  );
  const cells = await page.$$eval(".pvc-size-tables th, .pvc-size-tables td", (es) =>
    es.map((e) => e.textContent),
  );
  const overflow = await page.$$eval(".pvc-size-tables .site-data-table", (els) =>
    els.map((e) => e.scrollWidth - e.clientWidth),
  );
  await ctx.close();
  return { links, cells, overflow };
}

let failed = false;
for (const route of routes) {
  for (const width of widths) {
    const a = await read(before, width, route);
    const b = await read(after, width, route);
    const same =
      a.links.length > 0 &&
      JSON.stringify(a.links) === JSON.stringify(b.links) &&
      JSON.stringify(a.cells) === JSON.stringify(b.cells);
    if (!same) failed = true;
    console.log(
      `${route} @${width}: ${b.links.length} links, ${b.cells.length} cells, identical=${same}, ` +
        `sideways overflow px before=[${a.overflow}] after=[${b.overflow}]`,
    );
  }
}
await browser.close();
console.log(failed ? "FAIL: links or prices differ" : "PASS: every href, price and label identical");
process.exit(failed ? 1 : 0);
