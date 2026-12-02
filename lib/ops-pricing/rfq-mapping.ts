/**
 * Pipeline step 1: turn a website enquiry (rfqs row) into calculator input.
 * Pure and conservative: it only fills what the enquiry states, records every
 * assumption, and lists what is missing instead of guessing a quantity.
 */
import { softParseProjectSize } from "../rfq/soft-size-parse.ts";
import type { EngineName } from "./index.ts";

export type RfqForMapping = {
  rfq_number?: string | null;
  service_required?: string | null;
  services_requested?: string[] | null;
  company_name?: string | null;
  contact_name?: string | null;
  town?: string | null;
  project_location?: string | null;
  province?: string | null;
  project_description?: string | null;
  approximate_project_size?: string | null;
  approximate_project_size_text?: string | null;
  material_preference?: string | null;
  estimated_area_m2?: number | string | null;
  estimated_capacity_kl?: number | string | null;
  estimated_diameter_m?: number | string | null;
  estimated_height_m?: number | string | null;
  measurement_travel_km?: number | string | null;
};

export type MappingOverrides = Record<string, unknown> & { one_way_km?: number | null; capacity_kl?: number | null };

export type MappingResult = {
  engine: EngineName | null;
  input: Record<string, unknown>;
  /** Reservoir only: the pipeline picks the nearest standard size for this capacity. */
  capacity_kl: number | null;
  missing: string[];
  assumptions: string[];
  /** Words for the review's size check. */
  request_text: string;
};

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** Which calculator covers the service the customer chose. Null = quote by hand. */
export function engineForService(service: string | null | undefined): EngineName | null {
  const s = (service ?? "").toLowerCase();
  if (/steel (water )?tank|reservoir(?! repair)|zinc|corrugated/.test(s)) return "reservoir";
  if (/hdpe/.test(s)) return "hdpe";
  if (/pvc/.test(s)) return "pvc";
  if (/bitumen|torch/.test(s)) return "torch_on";
  return null;
}

export function mapRfqToInput(rfq: RfqForMapping, overrides: MappingOverrides = {}): MappingResult {
  const engine = engineForService(rfq.service_required);
  const sizeText = [rfq.approximate_project_size_text, rfq.approximate_project_size].filter(Boolean).join(" ");
  const text = [rfq.service_required, sizeText, rfq.material_preference, rfq.project_description].filter(Boolean).join(". ");
  const parsed = softParseProjectSize([sizeText, rfq.project_description].filter(Boolean).join(" "));
  const area = num(rfq.estimated_area_m2) ?? parsed.estimated_area_m2;
  const capacity = num(overrides.capacity_kl) ?? num(rfq.estimated_capacity_kl) ?? parsed.estimated_capacity_kl;
  const diameter = num(rfq.estimated_diameter_m) ?? parsed.estimated_diameter_m;
  const height = num(rfq.estimated_height_m) ?? parsed.estimated_height_m;
  const km = num(overrides.one_way_km) ?? num(rfq.measurement_travel_km);

  const missing: string[] = [];
  const assumptions: string[] = [];
  const input: Record<string, unknown> = {};
  const site = rfq.town || rfq.project_location || rfq.province || "";
  if (rfq.rfq_number) input.rfq_id = rfq.rfq_number;
  if (site) input.site = site;
  const customer = rfq.company_name || rfq.contact_name;
  if (customer) input.customer = customer;

  if (!engine) {
    return { engine: null, input, capacity_kl: null, missing: [`No calculator covers "${rfq.service_required ?? "this service"}": quote it by hand`], assumptions, request_text: text };
  }
  if (km !== null) input.one_way_km = km;
  else missing.push("one-way distance to site (km)");

  if (engine === "reservoir") {
    input.installed = true;
    input.roof = false;
    assumptions.push("Installed, with transport; no roof (house rule: only the roof is left out unless asked)");
    if (capacity === null && diameter === null) missing.push("size: capacity (kL) or diameter and rows");
    if (diameter !== null && capacity === null) {
      input.diameter_m = diameter;
      if (overrides.rows === undefined) missing.push("number of rows (height) for the given diameter");
    }
  }

  if (engine === "hdpe" || engine === "torch_on") {
    if (area !== null) input.net_area_m2 = area;
    else missing.push("area to line (m²)");
    const mm = /\b(0[.,]5|1[.,]0|1[.,]5|2[.,]0|1|2)\s*mm\b/i.exec(`${rfq.material_preference ?? ""} ${text}`);
    if (engine === "hdpe") {
      if (mm) input.thickness_mm = Number(mm[1].replace(",", "."));
      else missing.push("liner thickness (0.5, 1.0, 1.5 or 2.0 mm)");
      if (overrides.installed === undefined) missing.push("supply only or installed");
    } else {
      input.installed = true;
      assumptions.push("Installed (torch-on is applied by our crew)");
    }
  }

  if (engine === "pvc") {
    if (diameter !== null) {
      input.dam_diameter_m = diameter;
      if (height !== null) input.dam_height_m = height;
      else missing.push("dam depth or wall height (m)");
    } else {
      missing.push("dam size: diameter and height, or length, width and depth (m)");
    }
    if (overrides.installed === undefined) {
      input.installed = false;
      assumptions.push("Supply only, delivered (PVC default; installed only on request)");
    }
  }

  // The estimator's own values win; capacity is handled by the pipeline.
  for (const [k, v] of Object.entries(overrides)) {
    if (k === "capacity_kl" || v === undefined || v === null || v === "") continue;
    input[k] = v;
  }
  const resolved = (field: string) => input[field] !== undefined;
  const stillMissing = missing.filter((m) => {
    if (m.startsWith("one-way")) return !resolved("one_way_km");
    if (m.startsWith("area")) return !resolved("net_area_m2");
    if (m.startsWith("liner thickness")) return !resolved("thickness_mm");
    if (m.startsWith("supply only")) return !resolved("installed");
    if (m.startsWith("number of rows")) return !resolved("rows");
    if (m.startsWith("size:")) return !(resolved("diameter_m") && resolved("rows"));
    if (m.startsWith("dam depth")) return !resolved("dam_height_m");
    if (m.startsWith("dam size")) return !(resolved("dam_diameter_m") || resolved("dam_length_m"));
    return true;
  });
  return {
    engine,
    input,
    capacity_kl: engine === "reservoir" && !(resolved("diameter_m") && resolved("rows")) ? capacity : null,
    missing: stillMissing,
    assumptions,
    request_text: text,
  };
}
