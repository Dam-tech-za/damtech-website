#!/usr/bin/env node
/**
 * Layout check for the "More" bottom sheet on phones and in the DamTech Ops
 * app (no login needed). Builds the sheet's real markup with the site's CSS
 * inlined (globals.css without its @imports, plus the admin stylesheets;
 * page.setContent silently blocks file:// <link> stylesheets) and checks at
 * 360×640, 360×780 and 412×915 with every group closed and open:
 *   - the sheet is on screen; Close and Sign out are visible;
 *   - the last link can be scrolled into view inside the sheet;
 *   - no visible scrollbar; the page behind does not scroll;
 *   - the bottom tab bar does not cover the sheet.
 * Usage: node scripts/check-more-sheet.mjs [--css-dir styles] [--shots <dir>]
 * (part of npm run test:layout). Exit code 1 on any finding.
 * Regression of 1 Dec 2026: the menu could not scroll, so Sign out was out of reach.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);
const cssDir = arg("--css-dir") ?? "styles";
const shotsDir = arg("--shots");
const css =
  readFileSync("app/globals.css", "utf8").replace(/^@import[^;]+;/gm, "") +
  "\n" +
  ["admin-theme.css", "admin-layout.css", "admin-mobile-app.css"].map((f) => readFileSync(join(cssDir, f), "utf8")).join("\n");

// The owner's sections after the bottom-bar duplicates are left out (Projects board, Calendar, Install app).
const groups = [
  ["Overview", ["Overview"]],
  ["Enquiries", ["Enquiries", "Quotations"]],
  ["Online purchases", ["Online purchases"]],
  ["Liner courier", ["Liner courier"]],
  ["Projects", ["To do", "Supplier orders", "Reservoir BOQ"]],
  ["Customers", ["Customers", "Suppliers"]],
  ["Accounting", ["Dashboard", "Unmatched Xero"]],
  ["Settings", ["Settings", "Team", "Pricing", "Project templates", "Activity log"]],
];

const page = (open) => `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>${css}</style></head><body>
<div class="admin-shell"><input type="checkbox" id="t" class="admin-mobile-nav__toggle" checked>
<div class="admin-mobile-nav" role="dialog"><label for="t" class="admin-mobile-nav__backdrop"></label><div class="admin-mobile-nav__panel dt-more">
<label for="t" class="dt-more__handle"></label><div class="admin-mobile-nav__top"><p class="admin-mobile-nav__title">More</p><label for="t" class="admin-mobile-nav__close">Close</label></div>
<div class="dt-more__scroll"><section class="dt-more__account"><span class="dt-more__avatar">AD</span><span class="dt-more__who"><strong>André de Lange</strong><span class="dt-more__sub">Owner · owner@example.co.za</span></span></section>
<div class="dt-more__card"><a href="#" class="dt-more__row"><span>Phone notifications</span><span class="dt-more__chev">›</span></a><div class="dt-more__row"><span>App 0.1.10.1<span class="dt-more__sub">DamTech Ops</span></span><button class="dt-more__btn">Check for update</button></div></div>
<nav class="dt-more__card">${groups
  .map(([g, items]) =>
    items.length === 1
      ? `<a href="#" class="dt-more__row"><span>${g}</span><span class="dt-more__chev">›</span></a>`
      : `<details class="dt-more__group"${open ? " open" : ""}><summary class="dt-more__row"><span>${g}</span><span class="dt-more__fold">▾</span></summary><ul>${items.map((i) => `<li><a href="#" class="dt-more__sublink">${i}</a></li>`).join("")}</ul></details>`,
  )
  .join("")}</nav></div>
<div class="admin-mobile-nav__footer dt-more__footer"><button class="admin-btn admin-sign-out">Sign out</button></div></div></div>
<main style="height:3000px">page</main><nav class="admin-bottom-bar"><a class="admin-bottom-bar__item">Today</a><label for="t" class="admin-bottom-bar__item">More</label></nav></div></body></html>`;

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
let fails = 0;
try {
  for (const [w, h] of [[360, 640], [360, 780], [412, 915]]) {
    for (const open of [false, true]) {
      const p = await browser.newPage({ viewport: { width: w, height: h } });
      await p.setContent(page(open));
      await p.waitForTimeout(250); // let the slide-up animation finish
      await p.mouse.wheel(0, 400); // scrolling over the backdrop must not move the page
      const r = await p.evaluate(() => {
        const panel = document.querySelector(".dt-more");
        const sc = document.querySelector(".dt-more__scroll");
        const out = [];
        const pr = panel.getBoundingClientRect();
        if (pr.top < 0 || pr.bottom > innerHeight + 1) out.push(`sheet off-screen ${Math.round(pr.top)}-${Math.round(pr.bottom)}`);
        const so = document.querySelector(".admin-sign-out").getBoundingClientRect();
        if (so.top < 0 || so.bottom > innerHeight) out.push(`Sign out off-screen ${Math.round(so.top)}-${Math.round(so.bottom)}`);
        if (document.querySelector(".admin-mobile-nav__close").getBoundingClientRect().top < 0) out.push("Close off-screen");
        if (sc.offsetWidth - sc.clientWidth > 0) out.push("scrollbar visible");
        sc.scrollTop = 1e6;
        const links = [...sc.querySelectorAll("a,summary")].filter((e) => e.checkVisibility());
        const last = links[links.length - 1].getBoundingClientRect();
        const sr = sc.getBoundingClientRect();
        if (last.bottom > sr.bottom + 1) out.push(`last link unreachable (${Math.round(last.bottom)} > ${Math.round(sr.bottom)})`);
        if (window.scrollY > 0) out.push(`page behind scrolled ${window.scrollY}px`);
        const topEl = document.elementFromPoint(innerWidth / 2, innerHeight - 10);
        if (document.querySelector(".admin-bottom-bar").contains(topEl)) out.push("bottom bar covers the sheet");
        return { out, sheetH: Math.round(pr.height), scrollable: sc.scrollHeight > sc.clientHeight };
      });
      fails += r.out.length;
      console.log(`more sheet ${w}x${h} groups=${open ? "open" : "closed"}: sheet ${r.sheetH}px, scrolls=${r.scrollable} -> ${r.out.length ? r.out.join(" | ") : "OK"}`);
      if (shotsDir && w === 360 && h === 780) {
        await p.evaluate(() => {
          document.querySelector(".dt-more__scroll").scrollTop = 0;
        });
        await p.screenshot({ path: join(shotsDir, `more-${open ? "open" : "closed"}-360.png`) });
      }
      await p.close();
    }
  }
} finally {
  await browser.close();
}
if (fails) {
  console.error(`FAIL (${fails} findings)`);
  process.exit(1);
}
console.log("PASS: the More sheet scrolls, keeps Close and Sign out visible, and sits above the tab bar.");
