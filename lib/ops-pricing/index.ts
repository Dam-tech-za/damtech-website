/**
 * Operations pricing engines, by name. Each engine takes the raw calculator
 * input, a parameter version (stored in Supabase, never in this repository)
 * and the pricing date, and returns the same JSON as the Python calculator.
 */
import type { FamilyParams } from "./core.ts";
import { loadPvcParameters, pricePvc } from "./pvc.ts";
import { loadTorchOnParameters, priceTorchOn } from "./torch-on.ts";
import { loadHdpeParameters, priceHdpe, type StockLedgers } from "./hdpe.ts";
import { loadRingBeamParameters, priceRingBeam, type RingBeamParams } from "./ringbeam.ts";
import { loadReservoirParameters, priceReservoir, type ReservoirOverlays, type ReservoirParams } from "./reservoir.ts";

export type EngineName = "pvc" | "torch_on" | "hdpe" | "ringbeam" | "reservoir";

/** What an engine may need besides its parameters: own-stock ledgers for HDPE. */
export type EngineContext = { stock?: StockLedgers; overlays?: ReservoirOverlays };

export type Engine = {
  load(raw: unknown): unknown;
  price(input: Record<string, unknown>, params: unknown, asOf: string, context?: EngineContext): unknown;
};

export const ENGINES: Record<EngineName, Engine> = {
  pvc: {
    load: loadPvcParameters,
    price: (input, params, asOf) => pricePvc(input, params as FamilyParams, asOf),
  },
  torch_on: {
    load: loadTorchOnParameters,
    price: (input, params, asOf) => priceTorchOn(input, params as FamilyParams, asOf),
  },
  hdpe: {
    load: loadHdpeParameters,
    price: (input, params, asOf, context) => priceHdpe(input, params as FamilyParams, asOf, context?.stock ?? {}),
  },
  ringbeam: {
    load: loadRingBeamParameters,
    price: (input, params) => priceRingBeam(input, params as RingBeamParams),
  },
  reservoir: {
    load: loadReservoirParameters,
    price: (input, params, asOf, context) => priceReservoir(input, params as ReservoirParams, asOf, context?.overlays ?? {}),
  },
};

export { InputError, OutputError } from "./core.ts";
