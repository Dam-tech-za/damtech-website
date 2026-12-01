/**
 * PVC dam-lining pricing: TypeScript port of `pricing/pvc_pricing.py`
 * (operations repository). Policy text: `policies/12-pvc-lining-pricing-method.md`.
 * Same inputs, same output shape, same cents. Never issues a quote: the owner
 * (or an approver) signs off every quote.
 */
import {
  ceilInt,
  checkTotals,
  D,
  Dec,
  dropNulls,
  f0,
  f2,
  familyParams,
  floorDiv,
  InputError,
  max,
  money,
  moneyText,
  ONE,
  PI,
  R,
  pyStr,
  rejectUnknown,
  roundHalfUp,
  roundUp,
  s,
  siteEstablishmentFirst,
  solvePackagePrice,
  sum,
  targetGp,
  trDec,
  truthy,
  xeroLines,
  ZERO,
  type EngineException,
  type FamilyParams,
  type Line,
  type Severity,
} from "./core.ts";

const ALLOWED = new Set([
  "productivity_m2_day", "customer", "site", "quote_number", "rfq_id", "gsm", "installed", "one_way_km", "region", "dam_diameter_m", "dam_height_m",
  "dam_length_m", "dam_width_m", "truck_km_one_way", "dam_top_length_m", "dam_top_width_m", "dam_depth_m", "side_slope",
]);

type LinerParams = {
  roll_width_m: string | number;
  overlap_factor: string | number;
  wall_overhang_m: string | number;
  ring_waste: string | number;
  partial_strip?: { lap_m: string | number; max_width_m: string | number } | null;
  rates: Record<string, { cost_per_m2: string | number; status: string }>;
  [key: `description_${string}`]: string;
};

export function loadPvcParameters(raw: unknown): FamilyParams {
  return familyParams(raw as Parameters<typeof familyParams>[0]);
}

function numIn(raw: Record<string, unknown>, k: string, lo: string | number, hi: string | number): Dec {
  let x: Dec;
  try {
    x = D(raw[k]);
  } catch {
    throw new InputError(`'${k}' must be a number`);
  }
  if (!(D(lo).lte(x) && x.lte(D(hi)))) throw new InputError(`'${k}' must be between ${lo} and ${hi}`);
  return x;
}

export type LinerGeometry = {
  shape: string;
  floor_strips: number;
  floor_strip_length_m: Dec;
  floor_bought_m2: Dec;
  wall_strips: number;
  ring_length_m: Dec;
  ring_bought_m2: Dec;
  bought_m2: Dec;
  net_area_m2: Dec;
  waste_m2: Dec;
  effective_width_m: Dec;
  wall_top_strip: null | { piece_width_m: string; pieces_per_roll_width: number; roll_length_m: string; bought_m2: string };
};

/** Finished area, strips and liner bought, from the dam dimensions (`liner_geometry`). */
export function linerGeometry(raw: Record<string, unknown>, lp: LinerParams): LinerGeometry {
  const w = D(lp.roll_width_m);
  const eff = D(lp.roll_width_m).times(D(lp.overlap_factor));
  const over = D(lp.wall_overhang_m);
  const rw = D(lp.ring_waste);
  let floorStrips: number, floorBought: Dec, perimeter: Dec, shape: string, floorNet: Dec, floorLen: Dec, h: Dec;
  if ("dam_diameter_m" in raw) {
    const d = numIn(raw, "dam_diameter_m", "0.5", 200);
    h = numIn(raw, "dam_height_m", "0.1", 50);
    floorStrips = ceilInt(d.div(eff));
    floorBought = new Dec(floorStrips).times(d).times(w);
    perimeter = PI.times(d);
    shape = `circular dam ${pyStr(d)} m x ${pyStr(h)} m`;
    floorNet = PI.times(d.div(2).pow(2));
    floorLen = d;
  } else if ("dam_length_m" in raw) {
    const l = numIn(raw, "dam_length_m", "0.5", 1000);
    const wd = numIn(raw, "dam_width_m", "0.5", 1000);
    h = numIn(raw, "dam_height_m", "0.1", 50);
    const a: [number, Dec] = [ceilInt(wd.div(eff)), new Dec(ceilInt(wd.div(eff))).times(l).times(w)]; // strips along the length
    const b: [number, Dec] = [ceilInt(l.div(eff)), new Dec(ceilInt(l.div(eff))).times(wd).times(w)]; // strips along the width
    [floorStrips, floorBought] = a[1].lte(b[1]) ? a : b;
    perimeter = new Dec(2).times(l.plus(wd));
    shape = `rectangular dam ${pyStr(l)} m x ${pyStr(wd)} m x ${pyStr(h)} m`;
    floorNet = l.times(wd);
    floorLen = a[1].lte(b[1]) ? l : wd;
  } else if ("dam_top_length_m" in raw) {
    // Sloped earth dam: top dimensions, depth to the floor, side slope = run per metre of depth (1:1 -> 1).
    const tl = numIn(raw, "dam_top_length_m", "1", 1000);
    const tw = numIn(raw, "dam_top_width_m", "1", 1000);
    const depth = numIn(raw, "dam_depth_m", "0.3", 50);
    const sl = numIn(raw, "side_slope", "0", 5);
    const fl = tl.minus(new Dec(2).times(sl).times(depth));
    const fw = tw.minus(new Dec(2).times(sl).times(depth));
    if (fl.lt(1) || fw.lt(1)) throw new InputError("the floor would be smaller than 1 m: check the top size, depth and side slope");
    const a: [number, Dec] = [ceilInt(fw.div(eff)), new Dec(ceilInt(fw.div(eff))).times(fl).times(w)];
    const b: [number, Dec] = [ceilInt(fl.div(eff)), new Dec(ceilInt(fl.div(eff))).times(fw).times(w)];
    [floorStrips, floorBought] = a[1].lte(b[1]) ? a : b;
    floorLen = a[1].lte(b[1]) ? fl : fw;
    floorNet = fl.times(fw);
    h = depth.times(ONE.plus(sl.times(sl)).sqrt()); // wall height along the slope
    perimeter = new Dec(2).times(fl.plus(sl.times(depth)).plus(fw.plus(sl.times(depth)))); // half way up the slope
    shape = `sloped earth dam ${pyStr(tl)} m x ${pyStr(tw)} m at the top, ${pyStr(depth)} m deep, slope ${pyStr(sl)}:1, floor ${fl.toFixed()} m x ${fw.toFixed()} m`;
  } else {
    throw new InputError(
      "give dam_diameter_m and dam_height_m, or dam_length_m, dam_width_m and dam_height_m, or dam_top_length_m, dam_top_width_m, dam_depth_m and side_slope",
    );
  }
  const need = h.plus(over);
  const wallStrips = ceilInt(need.div(eff));
  const ringLen = perimeter.times(ONE.plus(rw));
  let ringBought = ringLen.times(w).times(new Dec(wallStrips));
  let top: LinerGeometry["wall_top_strip"] = null;
  const ps = lp.partial_strip;
  if (ps) {
    const full = floorDiv(need, eff);
    const piece = need.minus(new Dec(full).times(eff)).plus(D(ps.lap_m));
    if (full >= 1 && need.gt(new Dec(full).times(eff)) && piece.lte(D(ps.max_width_m))) {
      const pieces = floorDiv(w, piece);
      const rollLen = ringLen.div(new Dec(pieces));
      ringBought = ringLen.times(w).times(new Dec(full)).plus(rollLen.times(w));
      top = {
        piece_width_m: roundHalfUp(piece, 2).toFixed(2),
        pieces_per_roll_width: pieces,
        roll_length_m: roundHalfUp(rollLen, 2).toFixed(2),
        bought_m2: roundHalfUp(rollLen.times(w), 2).toFixed(2),
      };
    }
  }
  const net = floorNet.plus(perimeter.times(h.plus(over)));
  const bought = roundHalfUp(floorBought.plus(ringBought), 2);
  return {
    shape,
    floor_strips: floorStrips,
    floor_strip_length_m: roundHalfUp(floorLen, 2),
    floor_bought_m2: roundHalfUp(floorBought, 2),
    wall_strips: wallStrips,
    ring_length_m: roundHalfUp(ringLen, 2),
    ring_bought_m2: roundHalfUp(ringBought, 2),
    bought_m2: bought,
    net_area_m2: roundHalfUp(net, 2),
    waste_m2: roundHalfUp(bought.minus(net), 2),
    effective_width_m: eff,
    wall_top_strip: top,
  };
}

export type PvcResult = ReturnType<typeof pricePvc>;

export function pricePvc(rawInput: Record<string, unknown>, p: FamilyParams, asOf: string) {
  if (typeof rawInput !== "object" || rawInput === null || Array.isArray(rawInput)) throw new InputError("input must be a JSON object");
  const raw = dropNulls(rawInput);
  rejectUnknown(raw, ALLOWED);
  const lp = (p.raw as unknown as { materials: { liner: LinerParams } }).materials.liner;
  const { com, site: siteP } = p;
  const ex: EngineException[] = [];
  const add = (code: string, severity: Severity, message: string) => ex.push({ code, severity, message });

  const region = String(raw.region ?? "pretoria").toLowerCase();
  if (!(region in p.share)) throw new InputError("'region' must be 'pretoria' or 'cape'");
  const gsm = D(raw.gsm ?? 550).toDecimalPlaces(0, R.DOWN).toFixed();
  if (!(gsm in lp.rates)) throw new InputError("'gsm' must be 550 or 850");
  const installed = truthy(raw.installed);
  let km: Dec, tkm: Dec;
  try {
    km = D(raw.one_way_km ?? 0);
    tkm = D(raw.truck_km_one_way ?? 0);
  } catch {
    throw new InputError("distances must be numbers");
  }
  if (!(km.gte(0) && km.lte(3000)) || !(tkm.gte(0) && tkm.lte(3000))) throw new InputError("distances must be between 0 and 3000 km");
  const crewRate = trDec(p, "crew_rate_per_km_return");

  const g = linerGeometry(raw, lp);
  const rate = D(lp.rates[gsm].cost_per_m2);
  const costMat = money(g.bought_m2.times(rate));
  if (lp.rates[gsm].status !== "quoted") {
    add("UNVERIFIED_RATE", "info", `PVC ${gsm} gsm R${pyStr(rate)}/m2 is André's working rate (2 Nov 2026), not yet backed by a supplier quote.`);
  }
  if (installed) {
    add("INSTALLED_BY_EXCEPTION", "info", "PVC liners are quoted supply and delivery only; the client installs (policy 12). Installation and site establishment are on this quote only because the owner asked for them.");
  }
  const pkg = solvePackagePrice(costMat, p);
  const scaleGp = targetGp(pkg, p);
  const combined = pkg.div(costMat).minus(ONE);
  const f = p.share[region];
  let mMat = combined.times(f);
  let mInst = combined.times(ONE.minus(f));
  if (!installed) {
    // supply only carries the whole mark-up, so every quote lands on the GP scale
    mMat = combined;
    mInst = ZERO;
  }
  let minApplied = false;
  let matSell = money(costMat.times(ONE.plus(mMat)));
  let instSell = installed ? money(costMat.times(mInst)) : ZERO;
  if (installed && matSell.plus(instSell).lt(com.min_installed_job)) {
    minApplied = true;
    instSell = com.min_installed_job.minus(matSell);
    add("MIN_JOB", "info", `Package below the R${pyStr(com.min_installed_job)} minimum installed job: installation line raised to reach it.`);
  }
  if (!installed && matSell.lt(com.min_supply_job)) {
    minApplied = true;
    matSell = com.min_supply_job;
    add("MIN_JOB", "info", `Supply below the R${pyStr(com.min_supply_job)} minimum material job: raised to the minimum.`);
  }

  const lines: Line[] = [];
  // The liner is one line, quantity 1, priced as the full amount.
  const linerAmount = matSell;
  if (installed && minApplied) instSell = com.min_installed_job.minus(linerAmount);
  lines.push({ code: `${gsm}GSM`, description: lp[`description_${gsm}`], quantity: ONE, unit: linerAmount, amount: linerAmount });
  if (installed) lines.push({ code: "002", description: "Installation of PVC liner", quantity: ONE, unit: instSell, amount: instSell });
  let days = ZERO;
  let prod: Dec = siteP.production_m2_day;
  if (installed) {
    const step = siteP.day_step;
    // 500 m2/day normally, 150 m2/day on small or difficult sites (per job input)
    prod = raw.productivity_m2_day !== undefined ? numIn(raw, "productivity_m2_day", 50, 1000) : D(siteP.production_m2_day);
    days = max(siteP.min_days, roundUp(g.net_area_m2.div(prod).div(step), 0).times(step));
    lines.push({ code: "005", description: "Site establishment (days)", quantity: days, unit: siteP.day_rate, amount: money(days.times(siteP.day_rate)) });
    if (km.gt(siteP.refer_km_one_way)) add("REFER_REMOTE", "block", `Site ${pyStr(km)} km one way is over ${pyStr(siteP.refer_km_one_way)} km: refer to the owner.`);
    add("PRODUCTION_ASSUMED", "info", `Site days use ${pyStr(prod)} m2 per day (500 normally, 150 on small or difficult sites: productivity_m2_day).`);
  }
  if (km.gt(siteP.refer_km_one_way) && !installed) {
    add(
      "LONG_HAUL",
      "warn",
      `Delivery is ${pyStr(km)} km one way, over ${pyStr(siteP.refer_km_one_way)} km: transport at R${pyStr(crewRate)} per return km is ${moneyText(money(km.times(2).times(crewRate)))}. Confirm the delivery method and price with the owner (courier or freight may be cheaper).`,
    );
  }
  let transport = ZERO;
  if (km.gt(0)) {
    transport = money(km.times(2).times(crewRate));
    lines.push({ code: "003", description: installed ? "Crew travel (return km)" : "Transport (return km)", quantity: km.times(2), unit: crewRate, amount: transport });
  } else if (installed) {
    add("NO_DISTANCE", "block", "Installed jobs need a one-way distance: enter one_way_km (an estimate is fine and is stated on the quote).");
  } else {
    add("NO_DISTANCE", "warn", "one_way_km is 0: no transport line. Enter the one-way distance or state that the client collects.");
  }
  if (tkm.gt(0)) {
    const truckRate = trDec(p, "truck_rate_per_km_one_way");
    const tAmt = money(tkm.times(truckRate));
    lines.push({ code: "004", description: "Delivery - truck (one-way km)", quantity: tkm, unit: truckRate, amount: tAmt });
    transport = transport.plus(tAmt);
  }
  const sorted = siteEstablishmentFirst(lines);
  const sub = sum(sorted.map((l) => l.amount));
  const vat = money(sub.times(com.vat));
  const pkgSell = sum(sorted.filter((l) => !["005", "003", "004"].includes(l.code)).map((l) => l.amount));
  const gp = pkgSell.minus(costMat);
  const gpPct = pkgSell.gt(0) ? gp.div(pkgSell) : ZERO;
  if (installed && !minApplied && gpPct.minus(scaleGp).abs().gt("0.002")) {
    add("SCALE_DRIFT", "warn", `Achieved GP ${f2(gpPct.times(100))}% differs from the scale ${f2(scaleGp.times(100))}% by rounding of unit prices.`);
  }
  const projectAbove = D(p.raw.scope_limits.supplier_project_quote_above_m2);
  if (g.bought_m2.gt(projectAbove)) {
    add("SUPPLIER_PROJECT_QUOTE", "warn", `Over ${pyStr(projectAbove)} m2 of liner: ask the supplier for a project price.`);
  }
  add("SPLIT", "info", `Liner/installation split as HDPE (${f0(f.times(100))}% of the mark-up on the liner, the rest on installation); the total follows the 35-40% GP scale.`);
  const blocking = ex.filter((e) => e.severity === "block");
  const qf = p.raw.quote_format as { style: string; branding_theme: string };
  const xl = xeroLines(sorted);
  const totals = { total_excl_vat: s(sub), vat: s(vat), total_incl_vat: s(sub.plus(vat)) };
  checkTotals(xl, totals);
  return {
    engine: "damtech-pvc-pricing" as const,
    parameter_version: p.version,
    method_status: "APPROVED_2_NOV_2026_RATES_PROVISIONAL",
    as_of: asOf,
    status: blocking.length ? ("BLOCKED" as const) : ("READY_FOR_OWNER_APPROVAL" as const),
    ready_for_issue: false as const,
    confirm_price_before_sending: false,
    note: "Never issued automatically: owner approval is always required. Xero save as DRAFT only, Linings template.",
    input: { gsm, installed, one_way_km: s(km), region, site: String(raw.site ?? ""), customer: String(raw.customer ?? "") },
    liner: {
      shape: g.shape,
      floor_strips: g.floor_strips,
      floor_strip_length_m: s(g.floor_strip_length_m),
      floor_bought_m2: s(g.floor_bought_m2),
      wall_strips: g.wall_strips,
      ring_length_m: s(g.ring_length_m),
      ring_bought_m2: s(g.ring_bought_m2),
      bought_m2: s(g.bought_m2),
      net_area_m2: s(g.net_area_m2),
      waste_m2: s(g.waste_m2),
      effective_width_m: s(g.effective_width_m),
      wall_top_strip: g.wall_top_strip,
      rate_per_m2: s(rate),
      cost: s(costMat),
    },
    scale: {
      package_price_before_minimum: s(money(pkg)),
      target_gp_pct: s(roundHalfUp(scaleGp.times(100), 2)),
      combined_markup_pct: s(roundHalfUp(combined.times(100), 2)),
      material_markup_pct: s(roundHalfUp(mMat.times(100), 2)),
      installation_markup_pct: s(roundHalfUp(mInst.times(100), 2)),
      minimum_job_applied: minApplied,
    },
    site_establishment: { days: s(days), production_m2_day: s(installed ? prod : siteP.production_m2_day), amount: s(money(days.times(siteP.day_rate))) },
    transport: { one_way_km: s(km), truck_km_one_way: s(tkm), amount: s(transport) },
    xero_quote: {
      style: qf.style,
      branding_theme: qf.branding_theme,
      reference: raw.site ? `PVC ${gsm} gsm ${s(g.net_area_m2)} m2 - ${String(raw.site)}` : null,
      amounts_are: "Tax Exclusive",
      tax: "15% VAT on every line (Xero tax_type OUTPUT3 on drafts)",
      valid_days: com.validity_days.toNumber(),
      status: "DRAFT" as const,
      lines: xl,
    },
    totals,
    profitability: {
      direct_material_cost: s(costMat),
      package_sell: s(pkgSell),
      gross_profit: s(gp),
      gross_profit_pct: s(roundHalfUp(gpPct.times(100), 1)),
      basis: "liner and installation lines against liner cost; site establishment and transport sit outside the scale",
    },
    terms: { deposit_pct: s(com.deposit.times(100)), validity_days: com.validity_days.toNumber() },
    exceptions: ex,
  };
}
