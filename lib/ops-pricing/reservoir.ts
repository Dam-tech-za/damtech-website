/**
 * Corrugated reservoir pricing: TypeScript port of `pricing/reservoir_pricing.py`
 * and `pricing/validators.py` (operations repository). Same inputs, same output
 * JSON, same cents. Galvanised or Aluzinc walls, PVC or 0.5 mm HDPE liner, per-ring
 * wall design and full-span roof trusses. Never issues a quote.
 */
import { addDays, D, Dec, f0, InputError, ONE, OutputError, R as RM, ZERO, type EngineException, type Severity } from "./core.ts";
import { pySum } from "./pyfloat.ts";
import { roofCos, selectAndCost, type RoofStructureParams } from "./roof.ts";
import { designWall, type WallDesignParams, type WallRing } from "./wall-design.ts";

const PI = new Dec("3.14159265358979323846264338327950288419716939937510582097494");
const UNVERIFIED = new Set(["assumed", "provisional", "not_verified", "partly_verified"]);
const ALLOWED = new Set([
  "coating", "liner", "diameter_m", "rows", "liner_gsm", "roof", "installed", "one_way_km", "crew_override", "days_override",
  "nights_override", "tolls_per_trip", "extra1_description", "extra1_cost", "extra2_description", "extra2_cost",
  "discount_pct", "site", "customer", "quote_number", "rfq_id", "category", "needs_crane", "needs_earthworks",
  "needs_concrete_base", "roof_grade",
]);

export class MissingRate extends Error {
  override name = "MissingRate";
}
export class ParameterMismatch extends Error {
  override name = "ParameterMismatch";
}

type Rate = { value: string | number | null; label: string; status?: string; note?: string; quote_date?: string; valid_days?: number | string | null; quote_ref?: string | null };
type RawReservoir = {
  version: string;
  rates: Record<string, Rate>;
  geometry: Record<string, string | number>;
  labour: Record<string, string | number>;
  commercial: Record<string, string | number>;
  scope_limits: Record<string, string | number>;
  standard_sizes: Record<string, { min: number; max: number }>;
  derived_checks: Record<string, string | number>;
  charge_overrides?: Record<string, string | number>;
  travel_rule?: { single_return_trip?: boolean; accommodation_in_site_establishment?: boolean };
  policy?: { expired_rate_action?: string };
  roof_structure?: RoofStructureParams;
  wall_design?: WallDesignParams;
  coating?: { labels: Record<string, string> };
  hdpe_liner?: unknown;
  [key: string]: unknown;
};
type Overlay = { version: string; rates: Record<string, Rate>; roof_sheets_allowed?: string[]; labels?: Record<string, string> };

export type ReservoirParams = {
  raw: RawReservoir;
  version: string;
  rates: Record<string, Rate>;
  g: Record<string, Dec>;
  lab: Record<string, Dec>;
  com: Record<string, Dec>;
  lim: Record<string, Dec>;
  rate(key: string): Dec;
};
/** Aluzinc and HDPE-liner overlays, stored as their own parameter versions. */
export type ReservoirOverlays = { aluzinc?: Overlay; hdpe_liner?: Overlay };

const decMap = (o: Record<string, string | number>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, D(v)]));

function makeParams(raw: RawReservoir, g: Record<string, Dec>, lab: Record<string, Dec>, com: Record<string, Dec>, lim: Record<string, Dec>): ReservoirParams {
  return {
    raw, version: raw.version, rates: raw.rates, g, lab, com, lim,
    rate(key: string) {
      const v = raw.rates[key]?.value;
      if (v === null || v === undefined) throw new MissingRate(key);
      return D(v);
    },
  };
}

export function loadReservoirParameters(raw: unknown): ReservoirParams {
  const r = raw as RawReservoir;
  return makeParams(r, decMap(r.geometry), decMap(r.labour), decMap(r.commercial), decMap(r.scope_limits));
}

function applyCoating(p: ReservoirParams, coating: string, ov?: Overlay): ReservoirParams {
  if (coating !== "aluzinc") return p;
  if (!ov) throw new InputError("the Aluzinc parameter overlay is not available");
  const raw = structuredClone(p.raw);
  Object.assign(raw.rates, ov.rates);
  if (raw.roof_structure && ov.roof_sheets_allowed) {
    const rs = raw.roof_structure.roof_sheets;
    raw.roof_structure.roof_sheets = Object.fromEntries(Object.entries(rs).filter(([k]) => ov.roof_sheets_allowed!.includes(k)));
  }
  raw.coating = ov as RawReservoir["coating"];
  raw.version = `${p.version}+${ov.version}`;
  return makeParams(raw, p.g, p.lab, p.com, p.lim);
}

function applyLiner(p: ReservoirParams, liner: string, ov?: Overlay): ReservoirParams {
  if (liner !== "hdpe") return p;
  if (!ov) throw new InputError("the HDPE liner parameter overlay is not available");
  const raw = structuredClone(p.raw);
  Object.assign(raw.rates, ov.rates);
  raw.hdpe_liner = ov;
  raw.version = `${p.version}+${ov.version}`;
  return makeParams(raw, p.g, p.lab, p.com, p.lim);
}

function coat(p: ReservoirParams): [string, string, Record<string, string>] {
  const ov = p.raw.coating;
  if (!ov) {
    return ["galv_08", "galv_10", { wall: "Wall sheet 0.80 Galv Z275", upgrade10: "Upgrade to 1.0mm sheet (strengthened rows)", double: "Second 0.8mm sheet, curved (double rows)", shell_product: "Zinc Reservoir" }];
  }
  return ["az_08", "az_10", ov.labels];
}

const roundHalfUp = (x: Dec, places = 2) => x.toDecimalPlaces(places, RM.HALF_UP);
/** Excel ROUNDUP; places may be negative (-1 = next ten). */
function roundUp(x: Dec, places = 0): Dec {
  if (places >= 0) return x.toDecimalPlaces(places, RM.UP);
  const f = new Dec(10).pow(-places);
  return x.div(f).toDecimalPlaces(0, RM.UP).times(f);
}
const ceilInt = (x: Dec) => x.toDecimalPlaces(0, RM.CEILING).toNumber();
const money = (x: Dec) => roundHalfUp(x, 2);
const dmax = (a: Dec, b: Dec) => (b.gt(a) ? b : a);
/** Python `format(x.normalize(), "f")`. */
const numText = (x: Dec) => x.toFixed();
/** Python `str(float)` (repr): integral floats print with ".0". */
const pyRepr = (x: number) => (Number.isInteger(x) ? `${x}.0` : String(x));
/** Decimal of a float's repr: `D(repr(x))`. */
const dRepr = (x: number) => new Dec(String(x));
/** `_s()`: plain text, at most 6 decimals. */
function s(v: unknown): unknown {
  if (!(v instanceof Dec)) return v;
  return v.decimalPlaces() <= 6 ? v.toFixed() : roundHalfUp(v, 6).toFixed();
}

type Charges = { site: Dec; inst: Dec; km_cost: Dec; km_charge: Dec; crew: Dec; site_day: Dec | null };

/** Charge-out rates as the workbook's Price List derives them, then the owner overrides. */
export function derivedCharges(p: ReservoirParams): Charges {
  const site = roundUp(p.rate("crew_cost").div(ONE.minus(p.com.gp_labour)), -1);
  const inst = roundUp(p.rate("wages").div(ONE.minus(p.com.gp_labour)), -1);
  const kmCost = p.rate("fuel_use").div(100).times(p.rate("diesel")).plus(p.rate("wear"));
  let kmCharge = roundUp(kmCost.div(ONE.minus(p.com.gp_travel)).times(2), 0).div(2);
  const chk = p.raw.derived_checks;
  for (const [name, val] of [["site_est_charge", site], ["install_charge", inst], ["km_charge", kmCharge]] as const) {
    if (!D(chk[name]).eq(val)) throw new ParameterMismatch(`${name}: derived ${val.toFixed()} != workbook ${chk[name]}; rates changed - re-derive parameter file`);
  }
  const ov = p.raw.charge_overrides ?? {};
  if ("km_charge" in ov) kmCharge = D(ov.km_charge);
  const siteDay = "site_day_charge" in ov ? D(ov.site_day_charge) : null;
  return { site, inst, km_cost: kmCost, km_charge: kmCharge, crew: site.plus(inst), site_day: siteDay };
}

type Geometry = {
  h_listed: Dec; h_eff: Dec; area: Dec; vol: Dec; circ: Dec; sheets: number; wall_m: Dec; str_rows: number; dbl_rows: number; bolts: number;
  liner: Dec; roof_m2: Dec; roof_m: Dec; rafters: number; rafter_len: Dec; step: Dec;
  up_m?: Dec; dbl_m?: Dec; wind_rings?: number; wind_ring_m?: Dec; wall_pattern?: string; wall_max_util?: Dec; wall_rings?: WallRing[];
};

export function geometry(d: Dec, rows: number, roof: boolean, p: ReservoirParams): Geometry {
  const g = p.g;
  const r = new Dec(rows);
  const hListed = r.times(g.sheet_width);
  const hEff = hListed.minus(r.minus(1).times(g.row_lap));
  const area = PI.times(d).times(d).div(4);
  const circ = PI.times(d);
  let sheets = ceilInt(circ.div(g.sheet_len.minus(g.end_lap)));
  let wallM = roundUp(r.times(circ.plus(new Dec(sheets).times(g.end_lap))), 1);
  const step = g.sheet_width.minus(g.row_lap);
  let strRows = Math.min(rows, Math.max(0, ceilInt(hEff.minus(g.load_std.div(d)).div(step))));
  let dblRows = Math.min(rows, Math.max(0, ceilInt(hEff.minus(g.load_heavy.div(d)).div(step))));
  const int = (x: Dec) => x.toDecimalPlaces(0, RM.DOWN).toNumber();
  let bolts: number;
  if ("seam_bolts_per_line" in g) {
    bolts = rows * sheets * int(g.seam_bolt_lines) * int(g.seam_bolts_per_line) + (rows - 1) * int(g.row_seam_bolt_rows) * ceilInt(circ.div(g.bolt_pitch));
  } else {
    bolts =
      rows * sheets * 2 * (ceilInt(g.sheet_width.div(g.bolt_pitch)) + 1) +
      (rows - 1) * 2 * ceilInt(circ.plus(new Dec(sheets).times(g.end_lap)).div(g.bolt_pitch)) +
      strRows * sheets * 2 * (ceilInt(g.sheet_width.div(g.heavy_bolt_pitch)) - ceilInt(g.sheet_width.div(g.bolt_pitch)));
  }
  let extra: Partial<Geometry> = {};
  if (p.raw.wall_design) {
    // r13: cheapest gauge and bolt pattern per ring that passes every check
    const [wk, wk10] = coat(p);
    const fl = (x: Dec) => Number(x.toString());
    const wd = designWall(fl(d), rows, roof, [wk, wk10], {
      w: p.raw.wall_design,
      g: { sheet_width: fl(g.sheet_width), row_lap: fl(g.row_lap), sheet_len: fl(g.sheet_len), end_lap: fl(g.end_lap) },
      rate: (k) => fl(p.rate(k)),
      wallM2Pd: fl(p.lab.wall_m2_pd),
    });
    const rg = wd.rings;
    sheets = wd.sheets_per_ring;
    wallM = roundUp(dRepr(wd.wall_m_single), 1);
    strRows = wd.n_10 + wd.n_double_08 + wd.n_double_10;
    dblRows = wd.n_double_08 + wd.n_double_10;
    bolts = wd.seam_bolts + (rows - 1) * int(g.row_seam_bolt_rows) * ceilInt(circ.div(g.bolt_pitch));
    extra = {
      up_m: roundHalfUp(dRepr(pySum(rg.filter((x) => x.t_mm > 0.9).map((x) => x.sheet_m * x.plies))), 1),
      dbl_m: roundHalfUp(dRepr(pySum(rg.filter((x) => x.plies === 2).map((x) => x.sheet_m))), 1),
      wind_rings: wd.wind_rings,
      wind_ring_m: wd.wind_rings ? roundUp(dRepr(wd.wind_ring_m), 1) : ZERO,
      wall_pattern: wd.pattern,
      wall_max_util: dRepr(wd.max_util),
      wall_rings: rg,
    };
  }
  const liner = roundHalfUp(area.plus(circ.times(hEff.plus(g.liner_overhang))).times(ONE.plus(g.liner_waste)), 1);
  const cosp = roofCos(d, g);
  const roofM2 = roof ? roundHalfUp(area.div(cosp), 2) : ZERO;
  const cover = g.roof_sheet_cover ?? g.sheet_width.minus(g.end_lap);
  const roofM = roundUp(roofM2.div(cover).times(ONE.plus(g.roof_waste)), 1);
  const rafters = roof ? ceilInt(circ.div(g.rafter_spacing)) : 0;
  const rafterLen = d.div(2).div(cosp).plus(g.rafter_overhang);
  return {
    h_listed: hListed, h_eff: hEff, area, vol: roundHalfUp(area.times(hListed), 1), circ, sheets, wall_m: wallM, str_rows: strRows, dbl_rows: dblRows,
    bolts, liner, roof_m2: roofM2, roof_m: roofM, rafters, rafter_len: rafterLen, step, ...extra,
  };
}

function crewSize(d: Dec, p: ReservoirParams, override: number | null): number {
  if (override !== null) return override;
  return (d.gt(p.lab.crew_threshold_dia) ? p.lab.crew_large : p.lab.crew_small).toDecimalPlaces(0, RM.DOWN).toNumber();
}

// ---------------------------------------------------------------- input validation (validators.py)
function dec(raw: Record<string, unknown>, key: string, opts: { dflt?: Dec | null; lo?: Dec; hi?: Dec; required?: boolean } = {}): Dec | null {
  const v = raw[key];
  if (!(key in raw) || v === null || v === "") {
    if (opts.required) throw new InputError(`'${key}' is required`);
    return opts.dflt ?? null;
  }
  if (typeof v === "boolean") throw new InputError(`'${key}' must be a number`);
  let d: Dec;
  try {
    d = new Dec(String(v).trim());
  } catch {
    throw new InputError(`'${key}' must be a number, got ${JSON.stringify(v)}`);
  }
  if (!d.isFinite()) throw new InputError(`'${key}' must be finite`);
  if (opts.lo !== undefined && d.lt(opts.lo)) throw new InputError(`'${key}' must be >= ${opts.lo.toFixed()}`);
  if (opts.hi !== undefined && d.gt(opts.hi)) throw new InputError(`'${key}' must be <= ${opts.hi.toFixed()}`);
  return d;
}
function yesNo(raw: Record<string, unknown>, key: string, dflt = false): boolean {
  const v = raw[key];
  if (!(key in raw) || v === null || v === "") return dflt;
  if (typeof v === "boolean") return v;
  const t = String(v).trim().toLowerCase();
  if (["yes", "y", "true", "1"].includes(t)) return true;
  if (["no", "n", "false", "0"].includes(t)) return false;
  throw new InputError(`'${key}' must be Yes/No`);
}

type Inp = {
  liner: string; coating: string; roof_grade: string; diameter: Dec; rows: number; gsm: number; roof: boolean; installed: boolean; km: Dec;
  crew_override: number | null; days_override: Dec | null; nights_override: Dec | null; tolls: Dec; extra1_desc: string; extra1_cost: Dec;
  extra2_desc: string; extra2_cost: Dec; discount: Dec; site: string;
};

function validateInput(raw: Record<string, unknown>): Inp {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) throw new InputError("input must be a JSON object");
  const unknown = Object.keys(raw).filter((k) => !ALLOWED.has(k)).sort();
  if (unknown.length) throw new InputError(`unknown input field(s): [${unknown.map((u) => `'${u}'`).join(", ")}]`);
  const d = dec(raw, "diameter_m", { required: true })!;
  if (d.lte(0)) throw new InputError("'diameter_m' must be > 0");
  const rows = dec(raw, "rows", { required: true })!;
  if (!rows.isInteger() || ![1, 2, 3, 4].includes(rows.toNumber())) throw new InputError("'rows' must be 1, 2, 3 or 4");
  const gsm = dec(raw, "liner_gsm", { dflt: new Dec(550) })!;
  if (!gsm.eq(550) && !gsm.eq(800)) throw new InputError("'liner_gsm' must be 550 or 800");
  const km = dec(raw, "one_way_km", { dflt: ZERO, lo: ZERO })!;
  const discPct = dec(raw, "discount_pct", { dflt: ZERO, lo: ZERO, hi: new Dec(100) })!;
  const crewO = dec(raw, "crew_override", { lo: ONE });
  const daysO = dec(raw, "days_override", { lo: ZERO });
  const nightsO = dec(raw, "nights_override", { lo: ZERO });
  const tolls = dec(raw, "tolls_per_trip", { dflt: ZERO, lo: ZERO })!;
  const x1c = dec(raw, "extra1_cost", { dflt: ZERO, lo: ZERO })!;
  const x2c = dec(raw, "extra2_cost", { dflt: ZERO, lo: ZERO })!;
  const x1d = String(raw.extra1_description || "").trim();
  const x2d = String(raw.extra2_description || "").trim();
  if (x1c.gt(0) && !x1d) throw new InputError("extra item 1 has a cost but no description");
  if (x2c.gt(0) && !x2d) throw new InputError("extra item 2 has a cost but no description");
  if (crewO !== null && !crewO.isInteger()) throw new InputError("'crew_override' must be a whole number");
  const gradeKey = String(raw.roof_grade || "standard").trim().toLowerCase().replaceAll("-", "_").replaceAll(" ", "_");
  const grade = ({ high_strength: "high", high: "high", standard: "standard" } as Record<string, string>)[gradeKey];
  if (!grade) throw new InputError("'roof_grade' must be 'standard' or 'high' (high strength, on request)");
  const coatKey = String(raw.coating || "galv").trim().toLowerCase().replaceAll("-", "").replaceAll(" ", "");
  const coating = ({ galv: "galv", galvanised: "galv", galvanized: "galv", z275: "galv", zinc: "galv", aluzinc: "aluzinc", zincalume: "aluzinc", zincalum: "aluzinc", zincal: "aluzinc", az150: "aluzinc" } as Record<string, string>)[coatKey];
  if (!coating) throw new InputError("'coating' must be 'galv' (default) or 'aluzinc'");
  const linerKey = String(raw.liner || "pvc").trim().toLowerCase().replaceAll(" ", "");
  const liner = ({ pvc: "pvc", hdpe: "hdpe", "hdpe0.5": "hdpe", hdpe05: "hdpe", "0.5hdpe": "hdpe" } as Record<string, string>)[linerKey];
  if (!liner) throw new InputError("'liner' must be 'pvc' (default) or 'hdpe' (0.5 mm)");
  return {
    liner, coating, roof_grade: grade, diameter: d, rows: rows.toNumber(), gsm: gsm.toNumber(), roof: yesNo(raw, "roof"), installed: yesNo(raw, "installed"),
    km, crew_override: crewO !== null ? crewO.toNumber() : null, days_override: daysO, nights_override: nightsO, tolls, extra1_desc: x1d, extra1_cost: x1c,
    extra2_desc: x2d, extra2_cost: x2c, discount: discPct.div(100), site: String(raw.site || "").trim(),
  };
}

function scopeReferrals(raw: Record<string, unknown>, inp: Inp, p: ReservoirParams): [string, Severity, string][] {
  const out: [string, Severity, string][] = [];
  const lim = p.lim;
  if (inp.diameter.gt(lim.max_diameter_m)) out.push(["REFER_DIAMETER", "block", `Diameter ${inp.diameter.toFixed()} m exceeds ${lim.max_diameter_m.toFixed()} m: refer to the owner.`]);
  if (inp.km.gt(lim.max_km_one_way)) out.push(["REFER_DISTANCE", "block", `${inp.km.toFixed()} km one way exceeds ${lim.max_km_one_way.toFixed()} km: refer to the owner.`]);
  if (String(raw.category || "reservoir").trim().toLowerCase() !== "reservoir") out.push(["REFER_CATEGORY", "block", "Only zinc reservoirs are covered; HDPE/torch-on go through the owner."]);
  for (const [k, what] of [["needs_crane", "crane"], ["needs_earthworks", "earthworks"], ["needs_concrete_base", "concrete base"]]) {
    if (yesNo(raw, k)) out.push(["REFER_SCOPE", "block", `Site needs a ${what}: refer to the owner.`]);
  }
  if (inp.diameter.lt(3)) out.push(["NONSTANDARD_SMALL", "warn", "Diameter below the smallest listed size (3 m); sanity-check the quote."]);
  return out;
}

// ---------------------------------------------------------------- standard sizes (policy D-11)
export function standardSizes(p: ReservoirParams): [number, number][] {
  const out: [number, number][] = [];
  for (const rowsKey of Object.keys(p.raw.standard_sizes).sort()) {
    const rng = p.raw.standard_sizes[rowsKey];
    for (let dia = rng.min; dia <= rng.max; dia++) out.push([dia, Number(rowsKey)]);
  }
  return out;
}

/** Standard size nearest to the requested capacity. Ties go to the smaller volume. */
export function nearestStandardSize(capacityKl: Dec | string | number, p: ReservoirParams, rows: number | null = null) {
  const cap = D(capacityKl);
  let best: { diff: Dec; vol: Dec; dia: number; rows: number } | null = null;
  for (const [dia, r] of standardSizes(p)) {
    if (rows !== null && r !== rows) continue;
    const vol = geometry(new Dec(dia), r, false, p).vol;
    const diff = vol.minus(cap).abs();
    if (best === null || diff.lt(best.diff) || (diff.eq(best.diff) && vol.lt(best.vol))) best = { diff, vol, dia, rows: r };
  }
  if (best === null) throw new InputError(`no standard size for rows=${rows}`);
  return { diameter_m: best.dia, rows: best.rows, volume_kl: best.vol.toFixed(), requested_kl: cap.toFixed() };
}

// ---------------------------------------------------------------- the quote
type CostLine = { label: string; qty: Dec; unit_cost: Dec; cost: Dec; sell: Dec };

export function priceReservoir(rawInput: Record<string, unknown>, base: ReservoirParams, asOf: string, overlays: ReservoirOverlays = {}) {
  const inp = validateInput(rawInput);
  const p = applyLiner(applyCoating(base, inp.coating, overlays.aluzinc), inp.liner, overlays.hdpe_liner);
  const [wk, wk10, labC] = coat(p);
  const ch = derivedCharges(p);
  const used = new Set<string>();
  const rate = (key: string) => {
    used.add(key);
    return p.rate(key);
  };
  const d = inp.diameter;
  const rows = inp.rows;
  const inst = inp.installed;
  const roof = inp.roof;
  const geo = geometry(d, rows, roof, p);
  const com = p.com;
  const crew = crewSize(d, p, inp.crew_override);

  const pd = inst
    ? p.lab.setup_pd.plus(geo.circ.times(geo.h_eff.plus(new Dec(geo.dbl_rows).times(geo.step))).div(p.lab.wall_m2_pd)).plus(geo.roof_m2.div(p.lab.roof_m2_pd))
    : ZERO;
  const days = !inst ? ZERO : inp.days_override !== null ? inp.days_override : dmax(ONE, roundUp(pd.div(new Dec(crew)).times(2), 0).div(2));
  const overnight = inst && inp.km.gt(p.lab.day_trip_km);
  const trRule = p.raw.travel_rule ?? {};
  let nights: Dec;
  if (inp.nights_override !== null) nights = inp.nights_override;
  else if (trRule.accommodation_in_site_establishment) nights = ZERO; // r11: site establishment covers the night's accommodation
  else nights = overnight ? new Dec(Math.max(0, ceilInt(days) - 1)) : ZERO;
  let trips: number;
  if (!inst || trRule.single_return_trip) trips = inp.km.gt(0) ? 1 : 0;
  else trips = overnight ? 1 : ceilInt(days);
  const travKm = inp.km.times(2).times(trips);
  const kmCost = ch.km_cost;
  if (travKm.gt(0)) ["fuel_use", "diesel", "wear"].forEach((k) => used.add(k));

  const sellGp = (cost: Dec, gp: Dec) => money(cost.div(ONE.minus(gp)));
  const L = new Map<string, CostLine>();
  const line = (k: string, label: string, qty: Dec | number, unitCost: Dec, sellFn: (c: Dec) => Dec) => {
    const q = D(qty);
    const cost = money(q.times(unitCost));
    L.set(k, { label, qty: q, unit_cost: unitCost, cost, sell: sellFn(cost) });
  };
  const shell = (c: Dec) => sellGp(c, com.gp_shell);
  const roofGp = (c: Dec) => sellGp(c, com.gp_roof);

  const wall = geo.wall_m;
  const sOnly = new Dec(geo.str_rows - geo.dbl_rows);
  line("wall", labC.wall, wall, rate(wk), shell);
  line("curve", "Curving", wall, rate("curve"), shell);
  const upQty = geo.up_m !== undefined ? geo.up_m : roundHalfUp(wall.div(rows).times(sOnly), 1);
  const upUnit = upQty.gt(0) ? rate(wk10).minus(p.rate(wk)) : ZERO;
  line("upgrade10", labC.upgrade10, upQty, upUnit, shell);
  const dblQty = geo.dbl_m !== undefined ? geo.dbl_m : roundHalfUp(wall.div(rows).times(geo.dbl_rows), 1);
  line("double", labC.double, dblQty, p.rate(wk).plus(p.rate("curve")), shell);
  if (inp.liner === "hdpe") {
    const hdUnit = rate("hdpe_05").plus(rate("hdpe_weld")).plus(rate("hdpe_cut").div(geo.liner));
    line("liner", "HDPE liner 0.5 mm, welded on site", geo.liner, hdUnit, (c) => sellGp(c, com.gp_liner));
  } else {
    const gsmKey = inp.gsm === 800 ? "pvc_800" : "pvc_550";
    line("liner", "PVC liner", geo.liner, rate(gsmKey), (c) => sellGp(c, com.gp_liner));
  }
  // Roof: cheapest roof sheet + frame that passes the actual-load deflection check
  const rstr: Record<string, unknown> =
    roof && p.raw.roof_structure ? selectAndCost(d, { version: p.version, rs: p.raw.roof_structure, g: p.g, rate: (k) => p.rate(k) }, inp.roof_grade) : { scheme: "rafters" };
  const trusses = rstr.scheme === "trusses" || rstr.scheme === "full_span";
  const fullSpan = rstr.scheme === "full_span";
  if ("sheet_key" in rstr) {
    if (rstr.sheet_rate_key) used.add(rstr.sheet_rate_key as string);
    line("roof_sheet", rstr.sheet_label as string, geo.roof_m, rstr.sheet_rate as Dec, roofGp);
  } else {
    line("roof_sheet", "Roof sheet 0.53 AZ150", geo.roof_m, roof ? rate("roof_sheet") : p.rate("roof_sheet"), roofGp);
  }
  line("bolts", "Bolts, nuts & washers", geo.bolts, rate("bolt"), shell);
  line("outlet", "50mm threaded outlet connection", 1, rate("outlet"), shell);
  line("overflow", "50mm overflow", 1, rate("overflow"), shell);
  line("sundries", "Sealant, liner clips, top trim", geo.circ, rate("sundries"), shell);
  let ringM = d.gte("ring_dia" in com ? com.ring_dia : p.g.ring_dia) ? geo.circ : ZERO;
  if (roof && "top_ring_not_with_roof" in p.g) ringM = ZERO; // r13: the roof rim angle is the top ring of a roofed tank
  line("top_ring", "Top stiffener ring", ringM, ringM.gt(0) ? rate("top_ring") : p.rate("top_ring"), shell);
  if ((geo.wind_ring_m ?? ZERO).gt(0)) line("wind_ring", `Intermediate wind ring (${geo.wind_rings} x circumference)`, geo.wind_ring_m!, rate("top_ring"), shell);
  if ("rafters" in rstr && !trusses) {
    throw new OutputError(`parameter version ${p.version} uses rafter roofs, which the TypeScript engine does not support`);
  }
  line("rafters", "Roof rafters", trusses ? ZERO : roundHalfUp(new Dec(geo.rafters).times(geo.rafter_len), 2), roof && !trusses ? rate("rafter") : p.rate("rafter"), roofGp);
  line("post", "Centre post + ring", roof && !trusses ? 1 : 0, roof && !trusses ? rate("centre_post") : p.rate("centre_post"), roofGp);
  if (p.raw.roof_structure) {
    line(
      "roof_structure",
      fullSpan
        ? `Full-span roof trusses and rim angle (galvanised, ${rstr.trusses ?? 0} trusses)`
        : `Roof trusses, purlins, bracing and centre post (galvanised, ${rstr.trusses ?? 0} trusses)`,
      trusses ? 1 : 0,
      trusses ? (rstr.cost as Dec) : ZERO,
      roofGp,
    );
  }
  const screws = ceilInt(geo.roof_m2.times(p.g.roof_screws_m2));
  line("screws", "Roof screws", screws, roof ? rate("roof_screw") : p.rate("roof_screw"), roofGp);
  line("extra1", "Extra item 1", 1, inp.extra1_cost, shell);
  line("extra2", "Extra item 2", 1, inp.extra2_cost, shell);
  if (inst) ["crew_cost", "wages"].forEach((k) => used.add(k));
  const pdays = new Dec(crew).times(days);
  // r15: site establishment is charged in whole days, rounded up; installation stays on crew time
  const sstep = p.lab.site_day_step;
  const siteDays = sstep === undefined || inp.days_override !== null || !inst ? days : dmax(ONE, roundUp(days.div(sstep), 0).times(sstep));
  const spdays = new Dec(crew).times(siteDays);
  L.set("site_cost", {
    label: "Crew on site (site costs)", qty: spdays, unit_cost: p.rate("crew_cost"), cost: money(spdays.times(p.rate("crew_cost"))),
    sell: ch.site_day && !ch.site_day.isZero() ? money(siteDays.times(ch.site_day)) : money(spdays.times(ch.site)),
  });
  L.set("wages", { label: "Crew wages", qty: pdays, unit_cost: p.rate("wages"), cost: money(pdays.times(p.rate("wages"))), sell: money(pdays.times(ch.inst)) });
  const pn = new Dec(crew).times(nights);
  if (pn.gt(0)) used.add("accom");
  const accCost = money(pn.times(p.rate("accom")));
  L.set("accom", { label: "Accommodation", qty: pn, unit_cost: p.rate("accom"), cost: accCost, sell: accCost });
  L.set("travel", { label: "Travel (return km)", qty: travKm, unit_cost: kmCost, cost: money(travKm.times(kmCost)), sell: money(travKm.times(ch.km_charge)) });
  const tollCost = money(new Dec(trips).times(inp.tolls));
  L.set("tolls", { label: "Tolls", qty: new Dec(trips), unit_cost: inp.tolls, cost: tollCost, sell: tollCost });
  let costTotal = ZERO;
  for (const l of L.values()) costTotal = costTotal.plus(l.cost);

  // --- Xero lines (workbook rows 78-88)
  const rt = com.round_to;
  const upTo = (x: Dec) => roundUp(x.div(rt), 0).times(rt);
  const sellOf = (...ks: string[]) => ks.reduce((acc, k) => acc.plus(L.get(k)!.sell), ZERO);
  const volKl = geo.vol;
  const heightTxt = geo.h_listed.toFixed(3, RM.HALF_EVEN);
  type XL = { code: string; description: string; quantity: Dec; unit_price: Dec; amount: Dec };
  const xl: XL[] = [];
  const xline = (code: string, description: string, qty: Dec | number, unit: Dec) => {
    const q = D(qty);
    xl.push({ code, description, quantity: q, unit_price: money(unit), amount: money(q.times(unit)) });
  };
  const siteUnit = ch.site_day && !ch.site_day.isZero() ? ch.site_day : new Dec(crew).times(ch.site);
  xline("site_establishment", "Site Establishment", inst ? siteDays : 0, siteUnit);
  xline(
    "shell",
    `Supply of ${roundHalfUp(volKl, 0).toFixed(0)} kL ${labC.shell_product} (${numText(d)}m x ${heightTxt}m) - Shell only`,
    1,
    upTo(sellOf("wall", "curve", "upgrade10", "double", "bolts", "sundries", "top_ring").plus(L.has("wind_ring") ? L.get("wind_ring")!.sell : ZERO)),
  );
  const linerDesc =
    inp.liner === "hdpe" ? `HDPE Lining - 0.5mm ${roundHalfUp(geo.liner, 0).toFixed(0)}m2 (welded on site)` : `PVC Lining - ${inp.gsm}gsm ${roundHalfUp(geo.liner, 0).toFixed(0)}m2`;
  xline("liner", linerDesc, 1, upTo(sellOf("liner")));
  xline("fittings", "Fittings - 50mm threaded outlet connection and 50mm overflow", 1, upTo(sellOf("outlet", "overflow")));
  const roofDesc = fullSpan
    ? (rstr.purlins_used ?? true)
      ? `sheets, ${rstr.trusses} full-span galvanised steel trusses and purlins`
      : `sheets and ${rstr.trusses} ${inp.roof_grade === "high" ? "high-strength " : ""}full-span galvanised steel trusses with an angle around the rim`
    : trusses
      ? `sheets, ${rstr.trusses} galvanised steel trusses, purlins and centre post`
      : "sheets, rafters and centre post";
  const roofKeys = ["roof_sheet", "rafters", "post", "screws", ...(L.has("roof_structure") ? ["roof_structure"] : [])];
  xline("roof", `Supply of Corrugated ${labC.roof_word ?? ""}Roof (${numText(d)}m) - ${roofDesc}`, roof ? 1 : 0, upTo(sellOf(...roofKeys)));
  xline("installation", "Installation", inst ? 1 : 0, L.get("wages")!.sell);
  xline("accommodation", "Accommodation", pn, p.rate("accom"));
  xline("transport", "Transport", travKm, ch.km_charge);
  xline("tolls", "Tolls", inp.tolls.gt(0) ? trips : 0, inp.tolls);
  xline("extra1", `Additional: ${inp.extra1_desc}`, inp.extra1_cost.gt(0) ? 1 : 0, upTo(sellOf("extra1")));
  xline("extra2", `Additional: ${inp.extra2_desc}`, inp.extra2_cost.gt(0) ? 1 : 0, upTo(sellOf("extra2")));

  const sell0 = xl.reduce((a, x) => a.plus(x.amount), ZERO);
  const discR = money(sell0.times(inp.discount)).neg();
  const excl = sell0.plus(discR);
  const vat = money(excl.times(com.vat));
  const incl = excl.plus(vat);
  const gp = excl.minus(costTotal);
  const gpPct = !excl.isZero() ? gp.div(excl) : ZERO;
  const oh = money(excl.times(com.oh_pct));
  const nett = gp.minus(oh);
  const nettPct = !excl.isZero() ? nett.div(excl) : ZERO;
  const outLines = xl.filter((x) => x.quantity.gt(0));
  // Xero applies the discount per line; the calculator applies it to the total.
  const discF = inp.discount;
  const xeroLines = outLines.map((x) => ({ ...x, discount_pct: discF.times(100), line_amount: money(x.quantity.times(x.unit_price).times(ONE.minus(discF))) }));
  const xeroSub = xeroLines.reduce((a, x) => a.plus(x.line_amount), ZERO);

  // --- exceptions / readiness
  const ex: EngineException[] = [];
  const stale: { key: string; label: string; quote_ref: string | null; expired: string }[] = [];
  const add = (code: string, severity: Severity, message: string) => ex.push({ code, severity, message });
  for (const e of scopeReferrals(rawInput, inp, p)) add(...e);
  for (const key of [...used].sort()) {
    const r = p.rates[key];
    if (r.value === null || r.value === undefined) {
      add("MISSING_RATE", "block", `No rate for '${r.label}'.`);
      continue;
    }
    const qd = r.quote_date;
    const vd = r.valid_days;
    if (qd && vd !== null && vd !== undefined) {
      const expiry = addDays(qd, Math.trunc(Number(vd)));
      if (asOf > expiry) {
        const sev: Severity = p.raw.policy?.expired_rate_action === "block" ? "block" : "warn";
        const ref = "quote_ref" in r ? String(r.quote_ref ?? "None") : "quote";
        add("EXPIRED_RATE", sev, `'${r.label}' (${ref} dated ${qd}, valid ${vd} days) expired ${expiry}: priced on the expired rate; confirm the current price before the quote is sent.`);
        stale.push({ key, label: r.label, quote_ref: r.quote_ref ?? null, expired: expiry });
      }
    } else if (r.status !== undefined && UNVERIFIED.has(r.status)) {
      add("UNVERIFIED_RATE", "warn", `'${r.label}' is ${r.status}` + (r.note ? ` - ${r.note}` : "") + ".");
    }
  }
  if (inp.coating === "aluzinc") {
    add("ALUZINC_DRAFT", "warn", "Aluzinc (AZ150) reservoir: draft method (policy 13); wall sheet rate is a placeholder until the Aluzinc 0.8 mm quote is in. Confirm the price before sending.");
  }
  if (geo.wall_pattern !== undefined) {
    add(
      "WALL_DESIGN",
      "info",
      `Wall per ring, bottom to top: ${geo.wall_pattern} (max utilisation ${pyRepr(Number(geo.wall_max_util!.toString()))}); ` +
        `${geo.wind_rings} intermediate wind ring(s). Bolt lines 35 mm and 65 mm from the sheet end; a third line needs a 150 mm end lap. ` +
        "Sheet grade ISQ230 is assumed until a mill certificate is on file.",
    );
  } else if (geo.str_rows > 0) {
    add("STRENGTHENED", "warn", `${geo.str_rows} strengthened row(s) (${geo.dbl_rows} double); load limits, 1.0 mm price and bolt pitch are ASSUMED in the policy - confirm what is built.`);
  }
  if (fullSpan && d.gte(9)) add("ROOF_WALL_BOLTS", "info", "Fit 2 x M12 per truss end and at least two wall bolts near each truss end (the 0.8 mm wall is the weak link for uplift, André 3 Nov 2026).");
  if (fullSpan && inp.roof_grade === "high") {
    const loads = p.raw.roof_structure!.loads;
    add(
      "ROOF_HIGH_STRENGTH",
      "info",
      `High-strength roof on request: net uplift ${rstr.uplift_kpa} kPa, imposed ${rstr.imposed_kpa} kPa (standard roof ${loads.uplift_kpa} / ${loads.imposed_kpa} kPa). Dearer than the standard roof; confirm the customer wants it.`,
    );
  }
  if (fullSpan) {
    add(
      "ROOF_FULL_SPAN",
      "info",
      `Roof priced on ${rstr.trusses} full-span trusses at ${pyRepr(rstr.truss_spacing_m as number)} m centres, ${rstr.depth_rim_mm} mm deep at the rim and ` +
        `${rstr.depth_centre_mm} mm at the centre (${rstr.chord} chords, ${rstr.diagonal} webs, ${rstr.steel_kg} kg steel, max utilisation ${pyRepr(rstr.max_util as number)}). ` +
        "Fabrication, galvanizing and bolt prices, and angles above L 50x50x5, are estimates - confirm with suppliers; engineer to sign off.",
    );
    if ((rstr.depth_centre_mm as number) > 200) {
      add("ROOF_DEPTH_OVER_200", "warn", `The roof needs ${rstr.depth_centre_mm} mm truss depth at the centre (owner standard is 200 mm); confirm with the engineer.`);
    }
  }
  if (roof && rstr.sheet_key && rstr.sheet_key !== "0.53") {
    add(
      "ROOF_SHEET",
      "warn",
      `Cheapest roof is ${rstr.sheet_label} at R${(rstr.sheet_rate as Dec).toFixed()}/m (${rstr.sheet_status}): confirm the supplier price. ` +
        "The standard quote terms still say 0.53 mm roof sheeting - correct the terms before sending.",
    );
  }
  if (gpPct.lt(com.min_gp)) {
    add("GP_BELOW_MIN", "block", `GP ${gpPct.times(100).toFixed(1, RM.HALF_EVEN)}% is below the ${f0(com.min_gp.times(100))}% minimum; refer to the owner.`);
  }
  if (!outLines.reduce((a, x) => a.plus(x.amount), ZERO).eq(sell0)) add("INTERNAL_LINE_SUM", "block", "Xero lines do not sum to the calculator subtotal.");
  if (!xeroSub.eq(excl)) {
    add("DISCOUNT_ROUNDING", "block", `Per-line Xero discount gives ${xeroSub.toFixed(2)} but calculator total is ${excl.toFixed(2)} (difference ${xeroSub.minus(excl).toFixed(2)}); owner to decide before drafting.`);
  }
  const blocking = ex.some((e) => e.severity === "block");

  const inputOut: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(inp)) inputOut[k] = v instanceof Dec ? v.toFixed() : v;
  const result = {
    engine: "damtech-reservoir-pricing" as const,
    parameter_version: p.version,
    coating: inp.coating,
    liner: inp.liner,
    as_of: asOf,
    status: blocking ? ("BLOCKED" as const) : ("READY_FOR_OWNER_APPROVAL" as const),
    ready_for_issue: false as const,
    stale_rates: stale,
    confirm_price_before_sending: stale.length > 0,
    note: "Never issued automatically: owner approval is always required. Xero save as DRAFT only.",
    input: inputOut,
    measurements: Object.fromEntries(Object.entries(geo).map(([k, v]) => [k, s(v)])),
    crew: {
      people: crew, person_days: s(pd), days_on_site: s(days), site_establishment_days: s(siteDays), overnight, nights: s(nights), return_trips: trips,
      travel_km_return: s(travKm),
    },
    charges: Object.fromEntries(Object.entries(ch).map(([k, v]) => [k, s(v)])),
    cost_lines: Object.fromEntries(
      [...L].map(([k, l]) => [k, { label: l.label, qty: s(l.qty), unit_cost: s(l.unit_cost), cost: s(l.cost), sell: s(l.sell) }]),
    ),
    xero_quote: {
      reference: inp.site ? `Zinc reservoir ${numText(d)}m x ${heightTxt}m - ${inp.site}` : null,
      amounts_are: "Tax Exclusive",
      tax: "15% VAT on every line",
      valid_days: com.validity_days.toNumber(),
      status: "DRAFT" as const,
      lines: xeroLines.map((x) => ({ description: x.description, quantity: s(x.quantity), unit_price: s(x.unit_price), discount_pct: s(x.discount_pct), line_amount: s(x.line_amount) })),
    },
    totals: { subtotal_before_discount: s(sell0), discount: s(discR), total_excl_vat: s(excl), vat: s(vat), total_incl_vat: s(incl), xero_per_line_subtotal: s(xeroSub) },
    profitability: {
      total_cost: s(costTotal), gross_profit: s(gp), gross_profit_pct: s(roundHalfUp(gpPct.times(100), 1)), overhead_recovery: s(oh), nett_profit: s(nett),
      nett_profit_pct: s(roundHalfUp(nettPct.times(100), 1)), check: gpPct.gte(com.min_gp) ? "OK to send" : "BELOW MINIMUM GP: refer to owner",
    },
    terms: { deposit_pct: s(com.deposit.times(100)), validity_days: com.validity_days.toNumber() },
    roof_structure: roof ? Object.fromEntries(Object.entries(rstr).map(([k, v]) => [k, s(v)])) : null,
    exceptions: ex,
  };
  // validate_output: totals reconcile, no zero-quantity lines, status consistent
  if (!excl.plus(vat).eq(incl) || !sell0.plus(discR).eq(excl) || !excl.minus(costTotal).eq(gp)) throw new OutputError("totals do not reconcile");
  if (xeroLines.some((x) => x.quantity.lte(0))) throw new OutputError("zero-quantity line must be omitted");
  return result;
}
