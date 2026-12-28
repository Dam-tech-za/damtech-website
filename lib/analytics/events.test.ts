import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  classifyContactHref,
  contactClickParams,
  contactEventName,
  GENERAL_SERVICE,
  leadEventParams,
  pushDataLayerEvent,
  trackLeadSubmitted,
  serviceFromPath,
} from "./events.ts";

describe("contact click classification", () => {
  it("classifies phone, WhatsApp and email links", () => {
    assert.equal(classifyContactHref("tel:+27828531026"), "phone");
    assert.equal(classifyContactHref("https://wa.me/27828531026?text=Hi"), "whatsapp");
    assert.equal(classifyContactHref("https://api.whatsapp.com/send?phone=27"), "whatsapp");
    assert.equal(classifyContactHref("mailto:info@dam-tech.co.za"), "email");
  });

  it("ignores ordinary links", () => {
    assert.equal(classifyContactHref("/quote/"), null);
    assert.equal(classifyContactHref("https://www.dam-tech.co.za/"), null);
    assert.equal(classifyContactHref(null), null);
  });

  it("maps methods to event names", () => {
    assert.equal(contactEventName("phone"), "phone_click");
    assert.equal(contactEventName("whatsapp"), "whatsapp_click");
    assert.equal(contactEventName("email"), "email_click");
  });
});

describe("service from page path", () => {
  it("maps service pages to the quote form's service names", () => {
    assert.equal(serviceFromPath("/hdpe-dam-lining/"), "HDPE dam liner");
    assert.equal(serviceFromPath("/pvc-dam-lining/"), "PVC dam liner");
    assert.equal(serviceFromPath("/steel-water-storage-tanks/"), "Steel water tank");
    assert.equal(serviceFromPath("/dam-repair-services/"), "Dam leak repair");
    assert.equal(serviceFromPath("/roof-waterproofing/"), "Roof / home waterproofing");
    assert.equal(serviceFromPath("/waterproofing-pretoria/"), "Roof / home waterproofing");
    assert.equal(serviceFromPath("/torch-on-waterproofing/"), "Bitumen waterproofing");
  });

  it("groups dam liner hubs, sector and regional pages", () => {
    assert.equal(serviceFromPath("/dam-liners/"), "Dam liners");
    assert.equal(serviceFromPath("/farm-dam-liners/"), "Dam liners");
    assert.equal(serviceFromPath("/limpopo-dam-liners/"), "Dam liners");
  });

  it("uses the first segment and reports general elsewhere", () => {
    assert.equal(serviceFromPath("/shop/steel-tanks/"), "Shop");
    assert.equal(serviceFromPath("/calculators/dam-lining-area/"), "Calculators");
    assert.equal(serviceFromPath("/"), GENERAL_SERVICE);
    assert.equal(serviceFromPath("/about-us-waterproofing-company/"), GENERAL_SERVICE);
    assert.equal(serviceFromPath("/blog/some-post/"), GENERAL_SERVICE);
    assert.equal(serviceFromPath(null), GENERAL_SERVICE);
  });
});

describe("contact click params", () => {
  it("always carries page and service, plus the legacy page_path", () => {
    const params = contactClickParams({
      method: "whatsapp",
      location: "header",
      pathname: "/hdpe-dam-lining/",
    });
    assert.deepEqual(params, {
      contact_method: "whatsapp",
      link_location: "header",
      page: "/hdpe-dam-lining/",
      page_path: "/hdpe-dam-lining/",
      service: "HDPE dam liner",
    });
  });

  it("prefers a section's data-track-service over the page", () => {
    const params = contactClickParams({
      method: "phone",
      location: "mobile_sticky_bar",
      pathname: "/",
      explicitService: "Steel water tank",
    });
    assert.equal(params.service, "Steel water tank");
    assert.equal(params.page, "/");
  });

  it("covers the header and sticky-bar contact links", () => {
    for (const href of ["tel:+27828531026", "tel:+27673587425", "https://wa.me/27673587425"]) {
      const method = classifyContactHref(href);
      assert.ok(method, href);
      const params = contactClickParams({ method, location: "header", pathname: "/" });
      assert.equal(params.page, "/");
      assert.equal(params.service, GENERAL_SERVICE);
    }
  });
});

describe("lead params", () => {
  it("reports the chosen service and the page", () => {
    const params = leadEventParams({
      form: "simple_quote",
      pathname: "/quote/",
      service: "PVC dam liner",
      rfqNumber: "RFQ-1",
    });
    assert.equal(params.page, "/quote/");
    assert.equal(params.page_path, "/quote/");
    assert.equal(params.service, "PVC dam liner");
    assert.equal(params.lead_service, "PVC dam liner");
    assert.equal(params.rfq_number, "RFQ-1");
  });

  it("falls back to the page's service when none was chosen", () => {
    const params = leadEventParams({ form: "contact_form", pathname: "/roof-waterproofing/" });
    assert.equal(params.service, "Roof / home waterproofing");
    assert.equal(params.lead_service, undefined);
  });
});

describe("GA4 conversion delivery", () => {
  it("queues one guarded Google command per conversion and preserves custom GTM triggers", () => {
    const previous = process.env.NEXT_PUBLIC_GTM_ID;
    const dataLayer: unknown[] = [];
    const browser = {
      location: { pathname: "/quote/" },
      localStorage: { getItem: () => "analytics" },
      dataLayer,
    };
    Object.defineProperty(globalThis, "window", { value: browser, configurable: true });
    try {
      delete process.env.NEXT_PUBLIC_GTM_ID;
      trackLeadSubmitted({ form: "simple_quote", service: "PVC dam liner", rfqNumber: "RFQ-101" });
      for (const method of ["phone", "email", "whatsapp"] as const) {
        pushDataLayerEvent(contactEventName(method), { link_location: "header", email: "private" });
      }
      pushDataLayerEvent("generate_lead", {
        items: [{ item_id: "DMT-WT-10000", quantity: 2, price: 500, note: "private" }],
        lead_service: "private",
        rfq_number: "RFQ-102",
        send_to: "G-WRONG",
      });
      assert.equal(dataLayer.length, 5);
      const commands = dataLayer.map(entry => {
        assert.equal(Object.prototype.toString.call(entry), "[object Arguments]");
        const [action, event, fields] = Array.from(entry as IArguments);
        assert.equal(action, "event");
        assert.equal(fields.send_to, "G-F01WG96KRG");
        assert.doesNotMatch(JSON.stringify(fields), /private|RFQ-/);
        return { event, fields };
      });
      assert.deepEqual(commands.map(command => command.event), [
        "generate_lead", "phone_click", "email_click", "whatsapp_click", "generate_lead",
      ]);
      assert.equal(commands[0].fields.lead_form, "simple_quote");
      assert.equal(commands[0].fields.lead_service, "PVC dam liner");
      assert.equal(commands[1].fields.link_location, "header");
      assert.equal(commands[4].fields.value, 1000);
      assert.equal(commands[4].fields.currency, "ZAR");
      assert.deepEqual(commands[4].fields.items, [{ item_id: "DMT-WT-10000", quantity: 2, price: 500 }]);
      pushDataLayerEvent("view_item", { quantity: 1 });
      process.env.NEXT_PUBLIC_GTM_ID = "GTM-OTHER";
      pushDataLayerEvent("phone_click", { link_location: "footer" });
      assert.deepEqual(dataLayer.slice(5), [
        { event: "view_item", quantity: 1 },
        { event: "phone_click", link_location: "footer" },
      ]);
    } finally {
      Reflect.deleteProperty(globalThis, "window");
      if (previous === undefined) delete process.env.NEXT_PUBLIC_GTM_ID;
      else process.env.NEXT_PUBLIC_GTM_ID = previous;
    }
  });
});
