// Read-only checks on a local production build. Do not submit the order.
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";

const base = "http://127.0.0.1:" + (process.argv[2] || "3101");
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM });
try {
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: width === 390 ? 844 : 900 } });
    await page.route("**/*", r => r.request().url().startsWith(base + "/") && r.request().method() === "GET" ? r.continue() : r.abort());
    const go = path => page.goto(base + path, { waitUntil: "networkidle" });
    await go("/");
    const bar = page.locator('[data-track-location="mobile_sticky_bar"]');
    const prices = page.locator(".dt-hero__prices");
    const priceBox = await prices.boundingBox();
    assert.ok(priceBox.y + priceBox.height <= page.viewportSize().height);
    assert.equal(await prices.getAttribute("href"), "/shop/");
    const quote = await page.locator(".dt-hero__actions a").first().boundingBox();
    assert.ok(quote.y + quote.height <= page.viewportSize().height);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    console.log(width, "quote bottom", quote.y + quote.height, "prices", await prices.boundingBox());
    console.log("Initial fonts", await page.evaluate(() => performance.getEntriesByType("resource").filter(e => e.name.includes("woff2")).map(e => e.encodedBodySize)));
    if (width === 390) {
      for (const [y, hidden] of [[0, true], [650, false], [99999, true]]) {
        await page.evaluate(value => scrollTo({top:value, behavior:"instant"}), y);
        await page.waitForTimeout(400);
        assert.equal(await bar.evaluate(el => el.inert), hidden);
        assert.equal(await bar.evaluate(el => {
          const link = el.querySelector("a");
          link.focus({preventScroll:true});
          return document.activeElement === link;
        }), !hidden);
        await page.evaluate(() => document.activeElement.blur());
      }
      for (const selector of [".dt-proof__item", ".dt-tile"]) {
        assert.equal(await page.locator(selector).first().evaluate(el => getComputedStyle(el).opacity), "1");
      }
    }
    await prices.click();
    await page.waitForURL(base + "/shop/");
    await go("/pvc-tank-liners/checkout/?sku=DMT-PVC-550-05M-3R");
    assert.ok(await page.locator('[name="confirmPolicies"][required]').count());
    for (const path of ["/terms/#pvc", "/returns/#pvc"]) {
      assert.ok(await page.locator('a[href="' + path + '"]').count());
    }
    const options = page.locator('input[name="collection"]');
    assert.ok(await options.count() >= 2);
    for (const index of [1, 0]) {
      await options.nth(index).check();
      await page.getByText(index ? /Wait for our ready notice/ : /Delivery time is quoted separately/).first().waitFor();
      assert.ok(await page.locator('button[type="submit"]').first().isVisible());
    }
    for (const path of ["/terms/#pvc", "/returns/#pvc"]) {
      await go(path);
      assert.match(await page.locator("#pvc").innerText(), /PVC/);
      assert.match(await page.locator("main").innerText(), /full refund until manufacturing starts/);
    }
    for (const path of ["/hdpe-dam-lining/", "/steel-water-storage-tanks/"]) {
      await go(path);
      const video = page.locator("[data-motion-graphic] video").first();
      await video.scrollIntoViewIfNeeded();
      await page.waitForFunction(() => document.querySelector("[data-motion-graphic] video").currentTime > 0);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.waitForFunction(() => document.querySelector("[data-motion-graphic] video").paused);
      const time = await video.evaluate(v => v.currentTime);
      await page.waitForTimeout(350);
      assert.equal(await video.evaluate(v => v.currentTime), time);
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.waitForFunction(() => !document.querySelector("[data-motion-graphic] video").paused);
      await page.locator("[data-motion-graphic] button").first().click();
      for (const reducedMotion of ["reduce", "no-preference"]) {
        await page.emulateMedia({ reducedMotion });
        await page.waitForTimeout(200);
        assert.ok(await video.evaluate(v => v.paused));
      }
    }
    console.log(width, "passed");
    await page.close();
  }
} finally {
  await browser.close();
}
