#!/usr/bin/env node
/**
 * Layout and clipping check for the Projects page (no login needed).
 *
 * Builds the page's real DOM nesting (admin shell → content → pull-to-refresh
 * wrapper → .ops-projects-page → board panel → workspace → phone list with the
 * ProjectsMobileList markup) with ALL the admin stylesheets inlined
 * (page.setContent silently blocks file:// <link> stylesheets), then measures
 * it in Chromium:
 *
 * Phones, 360 and 412 px wide, with the filter panel closed, filter open and
 * search open, every stage group expanded (Completed included):
 *   - the project list must fill the screen (not collapse);
 *   - no element inside the list may be clipped: a scroll/overflow box showing
 *     less than its content (one-line ellipsis texts excepted), or a text
 *     element squashed under 10 px;
 *   - scrolled to the end, the last row must end above the bottom tab bar;
 *   - no sideways page scroll.
 * Desktop 1280×800: the board must fill the screen.
 *
 * Usage: node scripts/check-projects-layout.mjs [--css-dir styles]
 *        (npm run test:layout). Exit code 1 on any finding.
 * Set CHROMIUM_PATH to use a system Chromium.
 * Regressions caught: 1 Dec 2026 list cut off under "17 projects" (#60) and
 * stage chip row squashed to 12 of 48 px (after #61).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const cssDir = process.argv.includes("--css-dir") ? process.argv[process.argv.indexOf("--css-dir") + 1] : "styles";
const css = ["admin-theme.css", "admin-layout.css", "quote-templates.css", "admin-reservoir-boq.css", "admin-mobile-app.css"]
  .map((f) => readFileSync(join(cssDir, f), "utf8"))
  .join("\n");

const groups = [
  ["awaiting", "Awaiting deposit / confirmation", 5],
  ["planning", "Planning & materials", 1],
  ["on_site", "Scheduled & on site", 3],
  ["handover", "Handover & final payment", 4],
  ["completed", "Completed", 4],
];
const chips = ["All", "Deposit", "Planning", "On site", "Handover", "Done"];
const row = (i) =>
  `<li><a href="#" class="ops-mlist__row ops-mlist__card" style="--stage:#F59E0B"><span class="ops-mlist__name"><span class="ops-mlist__title">Project name ${i} Engineering (Pty) Ltd</span><span class="ops-mlist__client">Client · Town</span><span class="ops-mlist__next is-late">Confirm the deposit · 03 Dec</span></span><span class="ops-mlist__value">R262k</span><span class="ops-mlist__pay"><span class="ops-pay ops-pay--cell">Deposit paid</span></span></a></li>`;

function page(panel) {
  const panelHtml =
    panel === "filter"
      ? `<div class="ops-mlist__filters"><label>Stage<select class="admin-input"><option>All stages</option></select></label><label>Payment<select class="admin-input"><option>Any payment</option></select></label><label>Lead<select class="admin-input"><option>Everyone</option></select></label></div>`
      : panel === "search"
        ? `<input class="admin-input ops-mlist__search" type="search" placeholder="Customer, site, QU or INV number">`
        : "";
  const gs = groups
    .map(
      ([g, label, n]) =>
        `<section class="ops-mlist__group ops-mlist__group--${g}"><button type="button" class="ops-mlist__group-title" aria-expanded="true"><span class="ops-mlist__chevron">▾</span>${label} <span class="ops-mlist__n">${n}</span></button><ul class="ops-mlist__rows">${
          n ? Array.from({ length: n }, (_, i) => row(i)).join("") : '<li class="ops-mlist__none">Nothing here</li>'
        }</ul></section>`,
    )
    .join("");
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><style>${css}</style></head><body>
<div class="admin-shell"><aside class="admin-sidebar"></aside><div class="admin-shell__main"><header class="admin-header"><input class="admin-input" placeholder="Search"></header>
<div class="admin-shell__content"><nav class="admin-section-tabs"><a>All projects</a><a>To do</a><a>Supplier orders</a><a>Calendar</a></nav>
<div class="dt-ptr"><div class="dt-ptr__hint" style="height:0"></div>
<div class="admin-stack--page ops ops-projects-page"><div class="admin-page-header"><div><h1 class="admin-page-header__title">Projects</h1><p class="admin-page-header__description">Every won job, by stage.</p></div></div>
<section class="admin-panel admin-panel--board"><div class="ops-workspace"><div class="ops-mlist">
<div class="ops-mlist__bar"><span class="ops-mlist__count">17 projects</span><button class="ops-mlist__icon">S</button><button class="ops-mlist__icon${panel === "filter" ? " is-on" : ""}">F</button></div>
<div class="ops-mlist__chips" role="group">${chips.map((c, i) => `<button type="button" class="ops-chip${i === 0 ? " is-on" : ""}">${c}</button>`).join("")}</div>
${panelHtml}${gs}</div><div class="ops-workspace__desktop"><div class="ops-sheet" style="min-height:2000px">Board</div></div></div></section></div></div></div></div>
<nav class="admin-bottom-bar"><a class="admin-bottom-bar__item">Today</a><a class="admin-bottom-bar__item">Projects</a><a class="admin-bottom-bar__item">Calendar</a><a class="admin-bottom-bar__item">Alerts</a><a class="admin-bottom-bar__item">More</a></nav></div></body></html>`;
}

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
let findings = 0;
try {
  for (const width of [360, 412]) {
    for (const panel of ["none", "filter", "search"]) {
      const p = await browser.newPage({ viewport: { width, height: 780 } });
      await p.setContent(page(panel), { waitUntil: "load" });
      const res = await p.evaluate(() => {
        const out = [];
        const list = document.querySelector(".ops-mlist");
        const listHeight = Math.round(list.getBoundingClientRect().height);
        if (listHeight < 300) out.push(`project list only ${listHeight}px tall (collapsed)`);
        for (const el of list.querySelectorAll("*")) {
          const cs = getComputedStyle(el);
          if (cs.display === "none" || cs.visibility === "hidden") continue;
          const r = el.getBoundingClientRect();
          const name = typeof el.className === "string" && el.className ? `.${el.className.split(" ")[0]}` : el.tagName.toLowerCase();
          const clips = cs.overflowY !== "visible" || cs.overflowX !== "visible";
          // One-line ellipsis texts are meant to cut off sideways, not vertically.
          if (clips && el.scrollHeight - el.clientHeight > 2 && !/ops-mlist__(next|title|client)/.test(name)) {
            out.push(`${name} shows ${el.clientHeight}px of ${el.scrollHeight}px`);
          }
          if (el.children.length === 0 && el.textContent.trim() && r.height > 0 && r.height < 10) {
            out.push(`${name} squashed to ${r.height.toFixed(1)}px`);
          }
        }
        list.scrollTop = 1e6;
        const last = list.querySelector(".ops-mlist__group:last-child li:last-child").getBoundingClientRect();
        const bar = document.querySelector(".admin-bottom-bar").getBoundingClientRect();
        if (last.bottom > bar.top + 1) out.push(`last row ends at ${Math.round(last.bottom)}px, behind the bottom bar at ${Math.round(bar.top)}px`);
        const doc = document.documentElement;
        if (doc.scrollWidth > doc.clientWidth + 1) out.push(`page scrolls sideways (${doc.scrollWidth}px)`);
        const chipsRow = Math.round(document.querySelector(".ops-mlist__chips").getBoundingClientRect().height);
        return { out, listHeight, chipsRow };
      });
      findings += res.out.length;
      console.log(`phone ${width}px panel=${panel}: list ${res.listHeight}px, chip row ${res.chipsRow}px -> ${res.out.length ? res.out.join(" | ") : "OK"}`);
      await p.close();
    }
  }
  const desk = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await desk.setContent(page("none"), { waitUntil: "load" });
  const workspace = await desk.evaluate(() => Math.round(document.querySelector(".ops-workspace").getBoundingClientRect().height));
  const deskOk = workspace >= 400;
  if (!deskOk) findings++;
  console.log(`desktop 1280px: board ${workspace}px -> ${deskOk ? "OK" : "collapsed"}`);
} finally {
  await browser.close();
}
if (findings) {
  console.error(`FAIL (${findings} findings)`);
  process.exit(1);
}
console.log("PASS: Projects page fills the screen and nothing in the phone list is clipped.");
