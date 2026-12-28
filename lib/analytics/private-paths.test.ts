import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isPrivateTokenPath, isTrackablePath } from "./private-paths.ts";
import { eligibleView, isPublicPage } from "./view-policy.ts";

describe("analytics path rules", () => {
  it("treats tokenised customer pages as private", () => {
    assert.equal(isPrivateTokenPath("/q/abc123/"), true);
    assert.equal(isPrivateTokenPath("/q/abc123/accepted/"), true);
    assert.equal(isPrivateTokenPath("/quote/info/tok/"), true);
    assert.equal(isPrivateTokenPath("/quote/RFQ-2026-0001/upload/"), true);
  });

  it("keeps public quote pages trackable", () => {
    assert.equal(isTrackablePath("/quote/"), true);
    assert.equal(isTrackablePath("/quote/success/"), true);
    assert.equal(isTrackablePath("/quote/fallback/"), true);
    assert.equal(isTrackablePath("/waterproofing/"), true);
  });

  it("excludes admin and auth routes", () => {
    assert.equal(isTrackablePath("/admin/"), false);
    assert.equal(isTrackablePath("/admin/rfqs/1/"), false);
    assert.equal(isTrackablePath("/auth/callback/"), false);
  });
});

import { allows, canTrack, clearDeclinedData, parseChoice, revoked } from "./consent.ts";
import { pushDataLayerEvent } from "./events.ts";
import { trackMetaEvent } from "./meta-pixel.ts";

describe("optional measurement consent", () => {
  it("requires a recognised choice and keeps categories independent", () => {
    for (const value of [null, "", "granted", "true", "essential", "ALL"]) {
      assert.equal(allows(parseChoice(value), "analytics"), false);
      assert.equal(allows(parseChoice(value), "marketing"), false);
    }
    assert.equal(allows("analytics", "analytics"), true);
    assert.equal(allows("analytics", "marketing"), false);
    assert.equal(allows("marketing", "analytics"), false);
    assert.equal(allows("marketing", "marketing"), true);
    assert.equal(revoked("analytics", "all"), false);
    assert.equal(revoked("all", "marketing"), true);
    assert.equal(revoked("marketing", "analytics"), true);
    assert.equal(revoked("all", null), true);
  });

  it("does not queue events on refusal, storage failure or navigation to private pages", () => {
    const dataLayer: unknown[] = [];
    const pixel: unknown[] = [];
    let value = "essential";
    const location = { pathname: "/" };
    const browser = {
      location,
      localStorage: { getItem() {
        if (value === "blocked") throw new Error("Storage blocked");
        return value;
      } },
      dataLayer,
      fbq(...args: unknown[]) { pixel.push(args); },
    };
    const hit = () => {
      pushDataLayerEvent("phone_click");
      trackMetaEvent("Contact");
    };
    Object.defineProperty(globalThis, "window", { value: browser, configurable: true });
    try {
      hit();
      value = "blocked";
      hit();
      value = "analytics";
      hit();
      assert.deepEqual([dataLayer.length, pixel.length], [1, 0]);
      value = "marketing";
      hit();
      assert.deepEqual([dataLayer.length, pixel.length], [1, 1]);
      value = "all";
      for (const path of ["/admin/", "/auth/", "/q/token/", "/quote/info/token/", "/quote/RFQ-101/upload/"]) {
        location.pathname = path;
        hit();
      }
      assert.deepEqual([dataLayer.length, pixel.length], [1, 1]);
      location.pathname = "/quote/";
      hit();
      assert.deepEqual([dataLayer.length, pixel.length], [2, 2]);
      value = "essential";
      assert.equal(canTrack("analytics"), false);
      hit();
      assert.deepEqual([dataLayer.length, pixel.length], [2, 2]);
    } finally {
      Reflect.deleteProperty(globalThis, "window");
    }
  });

  it("only removes declined identifiers and leaves functional cookies alone", () => {
    const clears: string[] = [];
    const removed: string[] = [];
    const browser = {
      location: { hostname: "www.dam-tech.co.za" },
      sessionStorage: { removeItem(key: string) { removed.push(key); } },
    };
    const doc = {
      get cookie() { return "cart=x; _ga=1; _ga_123=1; _fbp=2; _fbc=2; session=3"; },
      set cookie(value: string) { clears.push(value); },
    };
    Object.defineProperty(globalThis, "window", { value: browser, configurable: true });
    Object.defineProperty(globalThis, "document", { value: doc, configurable: true });
    try {
      clearDeclinedData("analytics");
      assert.deepEqual(removed, ["damtech_lead_attribution"]);
      assert.ok(clears.some(line => line === "_fbp=; Max-Age=0; Path=/; Domain=dam-tech.co.za"));
      assert.ok(clears.every(line => line.startsWith("_fb")));
      clears.length = 0;
      clearDeclinedData("marketing");
      assert.equal(removed.length, 1);
      assert.ok(clears.some(line => line.startsWith("_ga_123=")));
      assert.ok(clears.every(line => line.startsWith("_ga")));
    } finally {
      Reflect.deleteProperty(globalThis, "window");
      Reflect.deleteProperty(globalThis, "document");
    }
  });
});


describe("public page counts", () => {
  const origin = "https://www.dam-tech.co.za";
  const pages = ["/", "/contact/"];
  const headers = { origin, "sec-fetch-site": "same-origin", "x-public-page": "/contact/" };
  it("accepts only public paths on the supplied sitemap", () => {
    assert.equal(eligibleView(new Headers(headers), origin, pages), "/contact/");
    assert.equal(isPublicPage("/unknown/", pages), false);
    for (const path of ["/admin/", "/auth/", "/q/key/", "/quote/info/key/",
      "/quote/ref/upload/", "/contact/?email=x", "/shop/checkout/", "/order/", "/thank-you/"]) {
      assert.equal(isPublicPage(path, [...pages, path]), false);
    }
  });
  it("drops cross-site, credentialed, referred and common crawler requests", () => {
    for (const [key, value] of Object.entries({
      origin: "https://example.org", "sec-fetch-site": "cross-site", cookie: "a=b",
      referer: origin, authorization: "test", "user-agent": "Googlebot",
    })) {
      assert.equal(eligibleView(new Headers({ ...headers, [key]: value }), origin, pages), null);
    }
  });
});
