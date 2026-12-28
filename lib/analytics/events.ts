import { SERVICE_OPTIONS } from "../form.ts";
import { canTrack } from "./consent.ts";
/**
 * GTM dataLayer events for conversion measurement.
 *
 * The default Google tag receives conversion commands directly. See
 * docs/seo-growth-baseline.md before adding any GTM event triggers.
 */

import { META_STANDARD_EVENTS, trackMetaEvent } from "./meta-pixel.ts";

export const CONVERSION_EVENTS = {
  /** Successful quote or contact form submission (GA4 recommended event). */
  generateLead: "generate_lead",
  phoneClick: "phone_click",
  whatsAppClick: "whatsapp_click",
  emailClick: "email_click",
} as const;

export type ContactMethod = "phone" | "whatsapp" | "email";

/** Classify a link href as a contact action, or null when it is not one. */
export function classifyContactHref(href: string | null | undefined): ContactMethod | null {
  if (!href) return null;
  const value = href.trim().toLowerCase();
  if (value.startsWith("tel:")) return "phone";
  if (value.startsWith("mailto:")) return "email";
  if (
    value.startsWith("https://wa.me/") ||
    value.startsWith("https://api.whatsapp.com/") ||
    value.startsWith("whatsapp:")
  ) {
    return "whatsapp";
  }
  return null;
}

export function contactEventName(method: ContactMethod): string {
  if (method === "phone") return CONVERSION_EVENTS.phoneClick;
  if (method === "whatsapp") return CONVERSION_EVENTS.whatsAppClick;
  return CONVERSION_EVENTS.emailClick;
}

/** Service reported for pages that are not about one service (home, about, blog…). */
export const GENERAL_SERVICE = "general";

/**
 * Page path → the service the page is about, in the quote form's SERVICE_OPTIONS
 * vocabulary where one fits, so contact clicks and leads can be compared by service.
 * First path segment only; anything unmatched reports GENERAL_SERVICE.
 */
const SERVICE_BY_SEGMENT: ReadonlyArray<[RegExp, string]> = [
  [/^hdpe-dam-lining$/, "HDPE dam liner"],
  [/^pvc-dam-lining$/, "PVC dam liner"],
  [/^pvc-tank-liners$/, "PVC tank liner"],
  [/^(steel-water-storage-tanks|agricultural-water-storage)$/, "Steel water tank"],
  [/^dam-repair-services$/, "Dam leak repair"],
  [/^concrete-reservoir-repair$/, "Reservoir repair"],
  [/^reservoir-lining$/, "Reservoir lining"],
  [/^(torch-on-dam-lining|torch-on-waterproofing|concrete-waterproofing)$/, "Bitumen waterproofing"],
  [
    /^(waterproofing|roof-waterproofing|foundation-waterproofing|waterproofing-membranes-and-coatings|waterproofing-[a-z-]+)$/,
    "Roof / home waterproofing",
  ],
  [/^(dam-liners|dam-lining-cost-south-africa|[a-z-]+-dam-liners)$/, "Dam liners"],
  [/^shop$/, "Shop"],
  [/^calculators$/, "Calculators"],
];

export function serviceFromPath(pathname: string | null | undefined): string {
  const segment = (pathname ?? "").split("/").filter(Boolean)[0]?.toLowerCase() ?? "";
  if (!segment) return GENERAL_SERVICE;
  for (const [pattern, service] of SERVICE_BY_SEGMENT) {
    if (pattern.test(segment)) return service;
  }
  return GENERAL_SERVICE;
}

/**
 * dataLayer params for a phone / WhatsApp / email click. Every click carries
 * `page` (pathname) and `service`; `page_path` stays for existing GTM variables.
 * `explicitService` comes from a `data-track-service` attribute when a section names one.
 */
export function contactClickParams(params: {
  method: ContactMethod;
  location: string;
  pathname: string;
  explicitService?: string | null;
}): Record<string, string> {
  const service = params.explicitService?.trim() || serviceFromPath(params.pathname);
  return {
    contact_method: params.method,
    link_location: params.location,
    page: params.pathname,
    page_path: params.pathname,
    service,
  };
}

/**
 * dataLayer params for a lead submission. `service` is what the visitor chose,
 * falling back to the page's service; `lead_service` keeps the raw choice.
 */
export function leadEventParams(params: {
  form: string;
  pathname: string;
  service?: string;
  rfqNumber?: string;
}): Record<string, string | undefined> {
  const chosen = params.service?.trim() || undefined;
  return {
    lead_form: params.form,
    lead_service: chosen,
    rfq_number: params.rfqNumber || undefined,
    page: params.pathname,
    page_path: params.pathname,
    service: chosen ?? serviceFromPath(params.pathname),
  };
}

type DataLayerWindow = Window & { dataLayer?: Array<Record<string, unknown> | IArguments> };

// The Google tag consumes an Arguments object, not an Array or a GTM event object.
function googleCommand(action: "event", name: string, fields: Record<string, unknown>): IArguments;
function googleCommand() {
  // eslint-disable-next-line prefer-rest-params -- the Google tag checks the object type
  return arguments;
}

const conversionNames = new Set<string>(Object.values(CONVERSION_EVENTS));

function conversionFields(event: string, params: Record<string, unknown>) {
  // Send only controlled values. Do not spread form fields, references or URLs.
  const fields: Record<string, unknown> = {
    send_to: "G-F01WG96KRG",
    service: serviceFromPath(window.location.pathname),
  };
  if (event !== CONVERSION_EVENTS.generateLead) {
    fields.contact_method = event.split("_")[0];
    if (typeof params.link_location === "string" &&
      ["header", "header_strip", "mobile_menu", "mobile_sticky_bar", "footer", "content", "other"]
        .includes(params.link_location)) {
      fields.link_location = params.link_location;
    }
    return fields;
  }
  if (typeof params.lead_form === "string" &&
    ["contact_form", "simple_quote", "detailed_rfq"].includes(params.lead_form)) {
    fields.lead_form = params.lead_form;
  }
  if (SERVICE_OPTIONS.some(service => service === params.lead_service)) {
    fields.service = fields.lead_service = params.lead_service;
  }
  const item = Array.isArray(params.items) ? params.items[0] : null;
  if (item && typeof item.item_id === "string" && /^DMT-[A-Z0-9-]+$/.test(item.item_id)
    && Number.isFinite(item.price) && Number.isSafeInteger(item.quantity) && item.quantity > 0) {
    fields.lead_form = "catalogue_invoice_request";
    fields.currency = "ZAR";
    fields.value = item.price * item.quantity;
    fields.items = [{ item_id: item.item_id, price: item.price, quantity: item.quantity }];
  }
  return fields;
}

export function pushDataLayerEvent(event: string, params: Record<string, unknown> = {}) {
  if (!canTrack("analytics")) return;
  const w = window as DataLayerWindow;
  w.dataLayer = w.dataLayer || [];
  // The published Damtech container loads GA4 but has no custom-event triggers.
  // Use one transport only. Custom containers retain their own object triggers.
  const container = process.env.NEXT_PUBLIC_GTM_ID?.trim() || "GTM-M5RQM6JW";
  if (container === "GTM-M5RQM6JW" && conversionNames.has(event)) {
    w.dataLayer.push(googleCommand("event", event, conversionFields(event, params)));
    return;
  }
  w.dataLayer.push({ event, ...params });
}

/** Fire once per successful lead submission. Never include names, emails or phone numbers. */
export function trackLeadSubmitted(params: {
  form: "simple_quote" | "contact_form" | "detailed_rfq";
  service?: string;
  rfqNumber?: string;
}) {
  if (typeof window === "undefined") return;
  pushDataLayerEvent(
    CONVERSION_EVENTS.generateLead,
    leadEventParams({ ...params, pathname: window.location.pathname }),
  );
  trackMetaEvent(META_STANDARD_EVENTS.lead, {
    content_name: params.form,
    content_category: params.service || undefined,
  });
}
