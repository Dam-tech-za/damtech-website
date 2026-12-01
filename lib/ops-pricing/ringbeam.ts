/**
 * Standard concrete ring beam for steel reservoirs: TypeScript port of
 * `pricing/ringbeam_pricing.py` (operations repository, policy 03 "Standard
 * ring beam"). Full cost build-up at the policy GP. Same output, same cents.
 */
import { D, Dec, f0, InputError, R, sum } from "./core.ts";

const ALLOWED = new Set(["tank_diameter_m", "one_way_km", "anchors", "gp", "customer", "site", "rows", "quote_number", "rfq_id"]);
/** Python `D(str(math.pi))`. */
const MATH_PI = new Dec("3.141592653589793");

type Rate = { value: string | number; status?: string };
export type RingBeamParams = {
  version: string;
  design: { width_m: string | number; depth_m: string | number; cover_mm: string | number };
  steel: { y12_kg_m: string | number; lap_allowance: string | number; link_hooks_m: string | number; link_spacing_m: string | number; r8_kg_m: string | number };
  rates: Record<string, Rate>;
  commercial: { gp: string | number; xero_item: string };
};

const q = (x: Dec, places: number) => x.toDecimalPlaces(places, R.HALF_UP);
const q2 = (x: Dec) => q(x, 2);

/** Python `str()` of a JSON value, for the `str(rows) != "4"` check. */
function pyText(v: unknown): string {
  if (v === undefined || v === null) return "None";
  if (typeof v === "boolean") return v ? "True" : "False";
  if (typeof v === "number" && !Number.isInteger(v)) return String(v);
  if (typeof v === "number") return String(v);
  return String(v);
}

export function loadRingBeamParameters(raw: unknown): RingBeamParams {
  return raw as RingBeamParams;
}

export function priceRingBeam(raw: Record<string, unknown>, p: RingBeamParams) {
  const bad = Object.keys(raw).filter((k) => !ALLOWED.has(k)).sort();
  if (bad.length) throw new InputError(`unknown input(s): [${bad.map((b) => `'${b}'`).join(", ")}]`);
  if (!("tank_diameter_m" in raw)) throw new InputError("'tank_diameter_m'");
  const d = D(raw.tank_diameter_m);
  if (d.lte(0)) throw new InputError("tank_diameter_m must be > 0");
  const km = D(raw.one_way_km ?? 0);
  const anchors = Math.trunc(Number(raw.anchors ?? 0));
  if (!Number.isFinite(anchors)) throw new InputError("anchors must be a whole number");
  const gp = D(raw.gp ?? p.commercial.gp);
  const r = Object.fromEntries(Object.entries(p.rates).map(([k, v]) => [k, D(v.value)])) as Record<string, Dec>;
  const w = D(p.design.width_m);
  const h = D(p.design.depth_m);
  const L = q2(MATH_PI.times(d));
  const vol = q(L.times(w).times(h), 3);
  const order = q(vol.times(new Dec(1).plus(r.concrete_waste)), 1);
  const cover = D(p.design.cover_mm).div(1000);
  const mainKg = new Dec(4).times(L).times(D(p.steel.y12_kg_m)).times(new Dec(1).plus(D(p.steel.lap_allowance)));
  const linkLen = new Dec(2).times(w.minus(new Dec(2).times(cover)).plus(h.minus(new Dec(2).times(cover)))).plus(D(p.steel.link_hooks_m));
  const links = L.div(D(p.steel.link_spacing_m)).toDecimalPlaces(0, R.CEILING).toNumber();
  const linkKg = new Dec(links).times(linkLen).times(D(p.steel.r8_kg_m));
  const steelKg = q(mainKg.plus(linkKg), 0);
  const days = Math.max(r.min_days.toDecimalPlaces(0, R.DOWN).toNumber(), L.div(r.metres_per_day).toDecimalPlaces(0, R.CEILING).toNumber());
  const pd = days * r.crew.toDecimalPlaces(0, R.DOWN).toNumber();
  // [description, quantity, quantity text (Python str), unit, rate key]
  const lines: [string, Dec, string, string, string][] = [
    ["Ready-mix concrete 30 MPa", order, order.toFixed(1), "m3", "concrete_m3"],
    ["Reinforcing steel 4 x Y12 + R8 links @ 300 mm, cut and bent", steelKg, steelKg.toFixed(0), "kg", "rebar_kg"],
    ["Formwork (top 150 mm)", L, L.toFixed(2), "m", "formwork_m"],
    ["Bitumen strip under the wall", L, L.toFixed(2), "m", "bitumen_strip_m"],
    ["Labour: trench, steel, shutter, pour", new Dec(pd), String(pd), "person-days", "labour_person_day"],
  ];
  if (anchors) lines.push(["Hold-down anchors (supply)", new Dec(anchors), String(anchors), "each", "anchor_each"]);
  if (km.gt(0)) lines.push(["Separate trip to cast the beam", km.times(2), km.times(2).toFixed(), "return km", "travel_km_return"]);
  const costLines = lines.map(([item, qv, qText, unit, key]) => ({
    item,
    qty: qText,
    unit,
    rate: String(p.rates[key].value),
    cost: q2(qv.times(r[key])).toFixed(2),
  }));
  const cost = sum(costLines.map((c) => D(c.cost)));
  const sell = q2(cost.div(new Dec(1).minus(gp)));
  const flags: { code: string; message: string }[] = [];
  if (Object.values(p.rates).some((v) => v.status === "assumed")) {
    flags.push({ code: "UNVERIFIED_RATE", message: "Concrete, steel, formwork, bitumen, anchor and production rates are assumed: get local ready-mix and steel quotes." });
  }
  if (d.gt(17)) flags.push({ code: "SITE_SPECIFIC_DESIGN", message: `${d.toFixed()} m is wider than 17 m: the standard ring beam does not apply; get a site-specific engineering design.` });
  if (d.lt(6) && pyText(raw.rows) !== "4") {
    flags.push({ code: "RING_BEAM_OPTIONAL", message: "Under 6 m (and not 3.05 m high): a sand pad is enough on firm ground; the ring beam is optional." });
  }
  const policyGp = D(p.commercial.gp);
  if (!gp.eq(policyGp)) flags.push({ code: "GP_OVERRIDE", message: `GP ${f0(gp.times(100))}% instead of the policy ${f0(policyGp.times(100))}% (owner instruction).` });
  const desc =
    `Concrete ring beam for a ${d.toFixed()} m tank: 300 mm wide x 500 mm deep, 30 MPa, 4 x Y12 with R8 links @ 300 mm, ` +
    `bitumen strip under the wall (${L.toFixed(2)} m long, about ${vol.toFixed(3)} m3), installed`;
  return {
    engine: "ringbeam" as const,
    parameter_version: p.version,
    input: raw,
    measurements: { length_m: L.toFixed(2), volume_m3: vol.toFixed(3), concrete_order_m3: order.toFixed(1), steel_kg: steelKg.toFixed(0), links, days },
    cost_lines: costLines,
    cost: q2(cost).toFixed(2),
    gp_pct: q2(gp.times(100)).toFixed(2),
    sell_excl_vat: sell.toFixed(2),
    xero_line: { item_code: p.commercial.xero_item, description: desc, quantity: 1, unit_amount: sell.toFixed(2) },
    terms:
      "Ring beam to Damtech's standard design (300 x 500 mm, 30 MPa, 4 x Y12, R8 links @ 300 mm, 50 mm cover, bitumen strip under the wall) " +
      "for firm ground (about 100 kPa). Soft or expansive ground, dolomite, fill or slopes need a site-specific design. " +
      "Fill and compaction inside the ring are by the client unless quoted.",
    exceptions: flags,
  };
}
