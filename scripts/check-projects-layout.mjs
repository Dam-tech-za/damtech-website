#!/usr/bin/env node
/**
 * Visual regression check for the Projects page layout (no login needed).
 *
 * Builds the page's real DOM nesting (admin shell → content → pull-to-refresh
 * wrapper → .ops-projects-page → board panel → workspace → phone list / desktop
 * board) with the real admin stylesheets, then measures it in Chromium:
 *   - phone 360×780: the project list must fill the screen (not collapse) and,
 *     with every stage group expanded (Completed included), the last card must
 *     end above the bottom tab bar once scrolled down;
 *   - desktop 1280×800: the board must fill the screen.
 *
 * Usage: node scripts/check-projects-layout.mjs [--css-dir styles]
 * Exit code 1 when a check fails. Set CHROMIUM_PATH to use a system Chromium.
 * Regression of 1 Dec 2026 (PR #60): the list was cut off under "17 projects".
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const cssDir = process.argv.includes("--css-dir") ? process.argv[process.argv.indexOf("--css-dir") + 1] : "styles";
const css = ["admin-theme.css", "admin-layout.css", "admin-mobile-app.css"].map((f) => readFileSync(join(cssDir, f), "utf8")).join("\n");

const rows = Array.from({ length: 17 }, (_, i) =>
  `<li><a class="ops-mlist__row ops-mlist__card" style="--stage:#026BC6" href="#"><span class="ops-mlist__name"><span class="ops-mlist__title">Project ${i + 1}</span><span class="ops-mlist__client">Customer · Town</span><span class="ops-mlist__next">Next action · 03 Dec</span></span></a></li>`,
).join("");

const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><style>${css}</style></head>
<body>
<div class="admin-shell">
  <aside class="admin-sidebar"></aside>
  <div class="admin-shell__main">
    <header class="admin-header">Header</header>
    <div class="admin-shell__content">
      <nav class="admin-section-tabs"><a href="#">All projects</a></nav>
      <div class="dt-ptr">
        <div class="dt-ptr__hint" style="height:0"></div>
        <div class="admin-stack--page ops ops-projects-page">
          <header class="admin-page-header"><h1>Projects</h1></header>
          <section class="admin-panel admin-panel--board">
            <div class="ops-workspace">
              <div class="ops-mlist">
                <div class="ops-mlist__bar"><span class="ops-mlist__count">17 projects</span></div>
                <div class="ops-mlist__chips"><button class="ops-chip is-on">All</button></div>
                ${["Awaiting deposit", "Planning", "Scheduled & on site", "Handover", "Completed"]
                  .map((g) => `<section class="ops-mlist__group"><button class="ops-mlist__group-title">${g}</button><ul class="ops-mlist__rows">${rows}</ul></section>`)
                  .join("")}
              </div>
              <div class="ops-workspace__desktop"><div class="ops-sheet" style="min-height:2000px">Board</div></div>
            </div>
          </section>
        </div>
      </div>
    </div>
  </div>
  <nav class="admin-bottom-bar"><a class="admin-bottom-bar__item" href="#">Today</a></nav>
</div>
</body></html>`;

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const failures = [];
try {
  const phone = await browser.newPage({ viewport: { width: 360, height: 780 } });
  await phone.setContent(html);
  const p = await phone.evaluate(() => {
    const list = document.querySelector(".ops-mlist");
    // Scroll whatever scrolls to the end, as a person would.
    for (const el of [list, document.querySelector(".ops-workspace"), document.querySelector(".admin-panel--board"), document.scrollingElement]) {
      if (el) el.scrollTop = el.scrollHeight;
    }
    const last = [...document.querySelectorAll(".ops-mlist__card")].pop().getBoundingClientRect();
    const bar = document.querySelector(".admin-bottom-bar").getBoundingClientRect();
    return { listHeight: Math.round(list.getBoundingClientRect().height), lastBottom: Math.round(last.bottom), barTop: Math.round(bar.top), pageWidth: document.documentElement.scrollWidth };
  });
  console.log("phone 360x780:", JSON.stringify(p));
  if (p.listHeight < 300) failures.push(`phone: project list is only ${p.listHeight}px tall (collapsed)`);
  if (p.lastBottom > p.barTop) failures.push(`phone: last card ends at ${p.lastBottom}px, behind the bottom bar at ${p.barTop}px`);
  if (p.pageWidth > 360) failures.push(`phone: page scrolls sideways (${p.pageWidth}px wide)`);

  const desk = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await desk.setContent(html);
  const d = await desk.evaluate(() => ({ workspace: Math.round(document.querySelector(".ops-workspace").getBoundingClientRect().height) }));
  console.log("desktop 1280x800:", JSON.stringify(d));
  if (d.workspace < 400) failures.push(`desktop: board is only ${d.workspace}px tall (collapsed)`);
} finally {
  await browser.close();
}
if (failures.length) {
  console.error("FAIL\n- " + failures.join("\n- "));
  process.exit(1);
}
console.log("OK: Projects page fills the screen on phone and desktop.");
