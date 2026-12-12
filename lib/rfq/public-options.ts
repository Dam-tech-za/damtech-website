/**
 * Zod-free RFQ options and helpers, safe for client bundles.
 * The zod schemas live in ./public-schema (server action + admin), which re-exports these.
 */
import { PROVINCE_OPTIONS } from "@/lib/form";
import type { MeasurementMethod, RfqAssetType } from "./calculations";

export const RFQ_ASSET_TYPES = [
  "earth_dam",
  "circular_open_reservoir",
  "corrugated_steel_tank",
  "concrete_rectangular_reservoir",
  "concrete_circular_reservoir",
  "existing_liner_repair",
  "torch_on",
  "other",
] as const satisfies readonly RfqAssetType[];

export const MEASUREMENT_METHODS = [
  "known_total_area",
  "dimensions",
  "separate_areas",
  "known_capacity",
  "catalogue_selection",
  "drawings",
  "site_measurement_required",
] as const satisfies readonly MeasurementMethod[];

export const SERVICE_TYPES = [
  "HDPE dam lining",
  "PVC or reinforced PVC reservoir lining",
  "Dortom lining",
  "Corrugated steel water tank",
  "Concrete reservoir waterproofing",
  "Torch-on waterproofing",
  "Existing liner repair",
  "Leak investigation",
  "Other",
] as const;

export const ASSET_TYPE_LABELS: Record<RfqAssetType, string> = {
  earth_dam: "Earth dam / reservoir",
  circular_open_reservoir: "Circular open reservoir",
  corrugated_steel_tank: "Corrugated steel water tank",
  concrete_rectangular_reservoir: "Concrete rectangular reservoir",
  concrete_circular_reservoir: "Concrete circular reservoir",
  existing_liner_repair: "Existing liner repair",
  torch_on: "Torch-on waterproofing",
  other: "Other",
};

export function validateProvince(province: string): string {
  if ((PROVINCE_OPTIONS as readonly string[]).includes(province)) return province;
  return "";
}

export function defaultMeasurementMethod(
  assetType: RfqAssetType,
  fromCalculator?: boolean,
): MeasurementMethod {
  if (assetType === "corrugated_steel_tank") {
    return fromCalculator ? "known_capacity" : "dimensions";
  }
  if (
    assetType === "earth_dam" ||
    assetType === "circular_open_reservoir"
  ) {
    return "known_total_area";
  }
  return "known_total_area";
}
