/**
 * HDPE geomembrane pricing: TypeScript port of `pricing/hdpe_pricing.py` and
 * `pricing/hdpe_stock.py` (operations repository). Same inputs, same output
 * shape, same cents. Own-stock balances come from the caller (the stock
 * ledger), never from a file. Never issues a quote.
 */
import {
  addDays,
  ceilInt,
  checkTotals,
  D,
  Dec,
  f0,
  f2,
  familyParams,
  InputError,
  interpLog,
  max,
  money,
  num,
  ONE,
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
  "customer", "site", "quote_number", "rfq_id", "region", "thickness_mm", "net_area_m2", "installed",
  "one_way_km", "delivery_km_one_way", "established", "productivity_m2_day", "material_rate_override", "geotextile", "mine_site", "fabrication", "rolls", "per_roll", "use_stock", "earth_dam", "perimeter_m",
]);

type ThicknessSpec = {
  roll_m2: string | number;
  roll_kg?: string | number | null;
  rate: string | number | null;
  quote_ref?: string;
  quote_date: string;
  validity_days?: string | number;
  rolls_per_load: string | number;
  note?: string;
};
type Supplier = { name: string; validity_days: string | number; cutting_fee: string | number; thickness: Record<string, ThicknessSpec> };
type StockLot = { rate: string | number; gp: string | number; ledger: string; source: string; regions?: string[] };
type HdpeRaw = {
  suppliers: Record<string, Supplier>;
  stock_lots?: Record<string, StockLot>;
  gp_by_thickness?: Record<string, string | number>;
  laps?: { roll_width_m: string | number; lap_m: string | number };
  anchor_trench?: { width_m: string | number };
  geotextile: { grades: Record<string, { supply_sell: string | number; install_sell: string | number; status: string; source: string }> };
  quote_format: { style: string; branding_theme: string; line_qty_one?: boolean; install_qty_basis?: string; min_lines_installed: number | string };
  split: { status: string };
  waste: { status?: string };
  scope_limits: { supplier_project_quote_above_m2: string | number };
};

/** A stock lot ledger: what was received and what has been issued (`pricing/stock/*.json`). */
export type StockLedger = { received_m2: string | number; issued?: { m2: string | number }[]; roll_m2?: string | number | null; lot?: string };
/** Ledgers keyed by the `ledger` name the parameter file gives the stock lot. */
export type StockLedgers = Record<string, StockLedger | undefined>;

export function stockBalance(ledger: StockLedger): Dec {
  return D(ledger.received_m2).minus(sum((ledger.issued ?? []).map((i) => D(i.m2))));
}

export function loadHdpeParameters(raw: unknown): FamilyParams {
  return familyParams(raw as Parameters<typeof familyParams>[0], true);
}

type Inputs = {
  earth_dam: boolean;
  perimeter: Dec | null;
  region: string;
  thk_key: string;
  area: Dec;
  installed: boolean;
  fab: boolean;
  per_roll: boolean;
  rolls_in: number | null;
  km: Dec;
  dkm: Dec;
  established: boolean;
  productivity: Dec;
  override: { value: Dec; source: string } | null;
  use_stock: boolean;
  geotextile: { area_m2: Dec; grade: string; cost_per_m2: Dec | null; source: unknown } | null;
  mine: boolean;
  site: string;
  customer: string;
};

function validateInput(raw: Record<string, unknown>, p: FamilyParams): Inputs {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) throw new InputError("input must be a JSON object");
  rejectUnknown(raw, ALLOWED);
  const pr = p.raw as unknown as HdpeRaw;
  const dec = (key: string, opts: { lo?: Dec; hi?: Dec; required?: boolean; dflt?: Dec | number | null } = {}): Dec | null => {
    const v = key in raw ? raw[key] : opts.dflt ?? null;
    if (v === null || v === undefined) {
      if (opts.required) throw new InputError(`'${key}' is required`);
      return null;
    }
    let x: Dec;
    try {
      x = D(v);
    } catch {
      throw new InputError(`'${key}' must be a number`);
    }
    if ((opts.lo !== undefined && x.lt(opts.lo)) || (opts.hi !== undefined && x.gt(opts.hi))) {
      throw new InputError(`'${key}' must be between ${opts.lo !== undefined ? pyStr(opts.lo) : "None"} and ${opts.hi !== undefined ? pyStr(opts.hi) : "None"}`);
    }
    return x;
  };
  const region = String(raw.region ?? "").toLowerCase();
  if (!(region in pr.suppliers)) throw new InputError("'region' must be 'pretoria' (Gundle) or 'cape' (AKS)");
  const thk = dec("thickness_mm", { required: true })!;
  let thkKey = thk.toFixed();
  thkKey = thkKey.includes(".") ? thkKey : `${thkKey}.0`;
  if (!(thkKey in pr.suppliers[region].thickness)) {
    throw new InputError("'thickness_mm' must be 0.5, 1.0, 1.5 or 2.0 (smooth). Textured and other grades are not covered: refer to the owner.");
  }
  const rollsIn = dec("rolls", { lo: new Dec(1), hi: new Dec(5000) });
  if (rollsIn !== null && !rollsIn.isInteger()) throw new InputError("'rolls' must be a whole number");
  const perRoll = truthy(raw.per_roll) || rollsIn !== null;
  const spec0 = pr.suppliers[region].thickness[thkKey];
  const area = rollsIn !== null ? rollsIn.times(D(spec0.roll_m2)) : dec("net_area_m2", { lo: new Dec(1), hi: new Dec(5000000), required: true })!;
  const fab = truthy(raw.fabrication);
  const installed = truthy(raw.installed) || fab;
  if (perRoll && installed) throw new InputError("Roll quotes are supply only: leave out 'installed' and 'fabrication', or price by area instead of by roll");
  const km = dec("one_way_km", { lo: ZERO, hi: new Dec(3000), dflt: 0 });
  const dkm = dec("delivery_km_one_way", { lo: ZERO, hi: new Dec(3000), dflt: km });
  if (km === null || dkm === null) throw new InputError("distances must be numbers");
  const est = truthy(raw.established);
  let prod = dec("productivity_m2_day", { lo: p.site.productivity_default_m2_day, hi: p.site.productivity_established_m2_day });
  if (prod === null) prod = est ? p.site.productivity_established_m2_day : p.site.productivity_default_m2_day;
  let override: Inputs["override"] = null;
  const ovr = raw.material_rate_override;
  if (ovr !== undefined && ovr !== null) {
    const o = ovr as Record<string, unknown>;
    if (typeof ovr !== "object" || Array.isArray(ovr) || !("value" in o) || !String(o.source ?? "").trim()) {
      throw new InputError("'material_rate_override' needs {'value': R/m2, 'source': 'quote reference'}");
    }
    override = { value: D(o.value), source: String(o.source) };
  }
  let geotextile: Inputs["geotextile"] = null;
  const geo = raw.geotextile;
  if (geo !== undefined && geo !== null) {
    const g = geo as Record<string, unknown>;
    if (typeof geo !== "object" || Array.isArray(geo) || !("area_m2" in g)) {
      throw new InputError("'geotextile' needs {'area_m2': n, 'grade': 'A5'|'A6'} (optional 'cost_per_m2' with 'source')");
    }
    const grade = String(g.grade ?? "A5");
    if (!(grade in pr.geotextile.grades)) throw new InputError("geotextile grade must be A5 or A6 (add other grades to the parameter file with a source)");
    geotextile = { area_m2: D(g.area_m2), grade, cost_per_m2: g.cost_per_m2 !== undefined && g.cost_per_m2 !== null ? D(g.cost_per_m2) : null, source: g.source };
    if (geotextile.cost_per_m2 !== null && !String(geotextile.source ?? "").trim()) throw new InputError("geotextile cost_per_m2 needs a source");
  }
  const earth = truthy(raw.earth_dam);
  const perim = dec("perimeter_m", { lo: new Dec(1), hi: new Dec(100000) });
  if (earth && perim === null && pr.anchor_trench) throw new InputError("'earth_dam' needs 'perimeter_m' (top perimeter of the dam) for the 1.5 m anchor trench");
  return {
    earth_dam: earth,
    perimeter: perim,
    region,
    thk_key: thkKey,
    area,
    installed,
    fab,
    per_roll: perRoll,
    rolls_in: rollsIn !== null ? rollsIn.toNumber() : null,
    km,
    dkm,
    established: est,
    productivity: prod,
    override,
    use_stock: "use_stock" in raw ? truthy(raw.use_stock) : true,
    geotextile,
    mine: truthy(raw.mine_site),
    site: String(raw.site || ""),
    customer: String(raw.customer || ""),
  };
}

export function priceHdpe(rawInput: Record<string, unknown>, p: FamilyParams, asOf: string, stock: StockLedgers = {}) {
  const inp = validateInput(rawInput, p);
  const pr = p.raw as unknown as HdpeRaw;
  const { com, site: siteP } = p;
  const sup = pr.suppliers[inp.region];
  const spec = sup.thickness[inp.thk_key];
  let ex: EngineException[] = [];
  const add = (code: string, severity: Severity, message: string) => ex.push({ code, severity, message });

  // --- 2. material
  const A = inp.area;
  let roll = D(spec.roll_m2);
  let waste: Dec, rolls: number, buy: Dec;
  if (inp.rolls_in !== null) {
    waste = ZERO;
    rolls = inp.rolls_in;
    buy = new Dec(rolls).times(roll);
  } else {
    let trench = ZERO;
    if (inp.earth_dam && pr.anchor_trench) trench = D(pr.anchor_trench.width_m).times(inp.perimeter!); // draft8: 1.5 m anchor trench
    if (pr.laps) {
      const lw = D(pr.laps.roll_width_m);
      const lap = D(pr.laps.lap_m);
      waste = lap.div(lw.minus(lap)); // draft8: waste = the overlap worked out from the roll width
    } else {
      waste = interpLog(A, p.waste);
    }
    buy = roundUp(A.plus(trench).times(ONE.plus(waste)), 0);
    rolls = ceilInt(buy.div(roll));
    if (inp.per_roll) buy = new Dec(rolls).times(roll);
  }
  const rollKg = truthy(spec.roll_kg) ? D(spec.roll_kg) : null;
  const kgM2 = rollKg ? rollKg.div(roll) : null;
  let rate: Dec, rateSrc: string;
  if (inp.override) {
    rate = inp.override.value;
    rateSrc = inp.override.source;
    add("RATE_OVERRIDE", "warn", `Material rate R${pyStr(rate)}/m2 entered by hand from '${rateSrc}'.`);
  } else if (spec.rate === null || spec.rate === undefined) {
    add("MISSING_RATE", "block", `${sup.name} has no ${inp.thk_key} mm smooth rate on file: ${spec.note ?? ""}`);
    rate = ZERO;
    rateSrc = "missing";
  } else {
    rate = D(spec.rate);
    rateSrc = spec.quote_ref ?? "";
    const expiry = addDays(spec.quote_date, Number(spec.validity_days ?? sup.validity_days));
    if (expiry < asOf) {
      add("EXPIRED_RATE", "warn", `${sup.name} ${inp.thk_key} mm R${pyStr(rate)}/m2 (${spec.quote_ref}) expired ${expiry}: priced on the expired rate; confirm the current price before the quote is sent.`);
    }
  }
  let cutFee = !buy.mod(roll).isZero() && !inp.per_roll ? D(sup.cutting_fee) : ZERO;
  // draft7: own stock lot at its own cost and a flat GP while the stock lasts
  let stockGp: Dec | null = null;
  const lot = pr.stock_lots?.[inp.thk_key];
  if (lot && !inp.override && inp.use_stock && (lot.regions ?? [inp.region]).includes(inp.region)) {
    const ledger = stock[lot.ledger];
    if (!ledger) throw new InputError(`stock ledger '${lot.ledger}' is not available`);
    const bal = stockBalance(ledger);
    if (bal.gte(buy)) {
      rate = D(lot.rate);
      rateSrc = lot.source;
      cutFee = ZERO;
      if (truthy(ledger.roll_m2) && inp.rolls_in === null && !inp.per_roll) {
        roll = D(ledger.roll_m2); // stock rolls are 7 m x 210 m, not the supplier's 7 m x 220 m
        rolls = ceilInt(buy.div(roll));
      }
      stockGp = D(lot.gp);
      ex = ex.filter((e) => e.code !== "EXPIRED_RATE");
      add(
        "STOCK_LOT",
        "info",
        `Own stock ${inp.thk_key} mm at R${String(lot.rate)}/m2, flat ${roundHalfUp(stockGp.times(100), 0).toFixed(0)}% GP; ${pyStr(buy)} m2 of ${pyStr(bal)} m2 in stock (issue it with pricing.hdpe_stock when the order is paid).`,
      );
    } else {
      add("STOCK_SHORT", "warn", `Own stock ${inp.thk_key} mm has ${pyStr(bal)} m2, less than the ${pyStr(buy)} m2 needed: priced on the supplier rate and the normal scale.`);
    }
  }
  let costMat = money(buy.times(rate).plus(cutFee));
  if (costMat.lte(0)) costMat = ZERO;

  // --- 3. pricing on the sliding scale
  let fixedGp: Dec | null = pr.gp_by_thickness?.[inp.thk_key] !== undefined ? D(pr.gp_by_thickness[inp.thk_key]) : null; // draft5: 0.5 mm at a flat GP
  if (stockGp !== null) fixedGp = stockGp;
  let pkg: Dec, scaleGp: Dec;
  if (costMat.gt(0) && fixedGp !== null) {
    scaleGp = fixedGp;
    pkg = costMat.div(ONE.minus(scaleGp));
    add("FIXED_GP", "info", `${inp.thk_key} mm HDPE priced at a flat ${roundHalfUp(scaleGp.times(100), 0).toFixed(0)}% gross profit (owner rule), not the sliding scale.`);
  } else if (costMat.gt(0)) {
    pkg = solvePackagePrice(costMat, p);
    scaleGp = targetGp(pkg, p);
  } else {
    pkg = ZERO;
    scaleGp = ZERO;
  }
  const combined = costMat.gt(0) ? pkg.div(costMat).minus(ONE) : ZERO;
  const f = p.share[inp.region];
  const mMat = combined.times(f);
  const mInst = combined.times(ONE.minus(f));
  let minApplied = false;
  let matSell: Dec, instSell: Dec;
  if (inp.installed) {
    matSell = money(costMat.times(ONE.plus(mMat)));
    instSell = money(costMat.times(mInst));
    if (matSell.plus(instSell).lt(com.min_installed_job) && costMat.gt(0)) {
      minApplied = true;
      instSell = com.min_installed_job.minus(matSell);
      add("MIN_JOB", "info", `Package below the R${pyStr(com.min_installed_job)} minimum installed job: installation line raised so the package is R${pyStr(com.min_installed_job)}.`);
    }
  } else {
    // a fixed-GP thickness sold supply-only carries the whole package on the material line
    matSell = fixedGp !== null ? money(pkg) : money(costMat.times(ONE.plus(mMat)));
    instSell = ZERO;
    if (matSell.lt(com.min_supply_job) && costMat.gt(0)) {
      minApplied = true;
      matSell = com.min_supply_job;
      add("MIN_JOB", "info", `Supply below the R${pyStr(com.min_supply_job)} minimum material job: raised to the minimum.`);
    }
  }
  const place = com.round_unit_price_places.toNumber();
  const code = ({ "0.5": "HDPE1", "1.0": "HDPE1", "1.5": "HDPE15", "2.0": "HDPE2" } as Record<string, string>)[inp.thk_key];
  const qf = pr.quote_format;
  let lines: Line[];
  let matLine: Dec;
  if (inp.per_roll) {
    const matUnit = roundHalfUp(matSell.div(new Dec(rolls)), 2);
    matLine = money(new Dec(rolls).times(matUnit));
    lines = [{ code, description: `${inp.thk_key} mm HDPE geomembrane roll, 7 m x ${num(roll.div(7))} m (${num(roll)} m²)`, quantity: new Dec(rolls), unit: matUnit, amount: matLine }];
  } else {
    const matUnit = roundHalfUp(matSell.div(buy), place);
    matLine = money(buy.times(matUnit));
    if (qf.line_qty_one) {
      // draft8: quantity 1, full amount, bought m2 in the description
      lines = [{ code, description: `${inp.thk_key} mm HDPE geomembrane incl. 150 mm overlaps${inp.earth_dam ? " and anchor trench" : ""} (${num(buy)} m²)`, quantity: ONE, unit: matLine, amount: matLine }];
    } else {
      lines = [{ code, description: `${inp.thk_key} mm HDPE geomembrane incl. laps and waste`, quantity: buy, unit: matUnit, amount: matLine }];
    }
  }
  let instLine = ZERO;
  if (inp.installed) {
    // draft6: installation quantity = material bought, so both lines show the same m2
    const instQty = qf.install_qty_basis === "buy" && !inp.per_roll ? buy : A;
    const instUnit = roundHalfUp(instSell.div(instQty), place);
    instLine = money(instQty.times(instUnit));
    const desc = inp.fab ? "Workshop fabrication incl. seam testing" : "Installation incl. overlaps and trenches";
    if (qf.line_qty_one && !inp.per_roll) lines.push({ code: "002", description: `${desc} (${num(buy)} m²)`, quantity: ONE, unit: instLine, amount: instLine });
    else lines.push({ code: "002", description: desc, quantity: instQty, unit: instUnit, amount: instLine });
  }

  // --- 1. site establishment
  let days = ZERO;
  let estLine = ZERO;
  if (inp.installed && !inp.fab) {
    const step = siteP.day_step;
    days = max(siteP.min_days, roundUp(A.div(inp.productivity).div(step), 0).times(step));
    const remote = inp.km.gt(siteP.remote_km_one_way);
    const dayRate = remote ? siteP.remote_rate : siteP.regional_rate;
    estLine = money(days.times(dayRate));
    lines.push({ code: "005", description: remote ? "Site establishment incl. accommodation (days)" : "Site establishment (days)", quantity: days, unit: dayRate, amount: estLine });
    if (inp.km.gt(siteP.refer_km_one_way)) {
      add("REFER_REMOTE", "warn", `Site ${pyStr(inp.km)} km one way is over ${pyStr(siteP.refer_km_one_way)} km: tier T3 in the approved policy; owner reviews risk allowances and accommodation.`);
    }
    if (!inp.established && inp.productivity.eq(siteP.productivity_default_m2_day) && A.gte(5000)) {
      add("PRODUCTIVITY", "info", `Priced at ${num(inp.productivity)} m2/day. If the crew is already established on site, up to ${num(siteP.productivity_established_m2_day)} m2/day applies and the site establishment line shrinks.`);
    }
  }

  // --- 4. transport
  const kmRet = inp.km.times(2);
  let loads = 0;
  let transportAmt = ZERO;
  if (inp.km.gt(0) || inp.dkm.gt(0)) {
    if (buy.lt(trDec(p, "roll_threshold_m2"))) {
      const skm = inp.km.gt(0) ? inp.km : inp.dkm;
      const small = trDec(p, "small_rate_per_km_return");
      transportAmt = money(skm.times(2).times(small));
      lines.push({ code: "003", description: "Transport (return km)", quantity: skm.times(2), unit: small, amount: transportAmt });
    } else {
      loads = ceilInt(new Dec(rolls).div(D(spec.rolls_per_load)));
      const large = trDec(p, "large_rate_per_km_return");
      const qty = inp.dkm.times(2).times(new Dec(loads));
      const dAmt = money(qty.times(large));
      lines.push({ code: "FRT", description: "Material delivery (return km x loads)", quantity: qty, unit: large, amount: dAmt });
      transportAmt = transportAmt.plus(dAmt);
      if (inp.installed && !inp.fab && p.tr.crew_travel_with_large_delivery === true) {
        const crew = trDec(p, "crew_rate_per_km_return");
        const cAmt = money(kmRet.times(crew));
        lines.push({ code: "003", description: "Crew travel (return km)", quantity: kmRet, unit: crew, amount: cAmt });
        transportAmt = transportAmt.plus(cAmt);
        add("CREW_TRAVEL_ASSUMED", "info", "Crew travel is added on top of heavy delivery (assumed practice, as on QU0346): owner to confirm.");
      }
    }
  } else if (inp.fab) {
    add("CLIENT_COLLECTS", "info", "Workshop fabrication with no distance given: no transport line (client collects from our yard).");
  } else if (inp.installed) {
    add("NO_DISTANCE", "block", "Installed jobs need a one-way distance for the transport line: enter one_way_km (an estimate is fine and is stated on the quote).");
  } else {
    add("NO_DISTANCE", "warn", "one_way_km is 0: no transport line. Enter the one-way distance from the yard or state that the client collects.");
  }

  // --- optional geotextile (bought out at the previous quote's selling rate)
  const geo = inp.geotextile;
  if (geo) {
    const g = pr.geotextile.grades[geo.grade];
    const gs = geo.cost_per_m2 === null ? D(g.supply_sell) : geo.cost_per_m2;
    const gi = D(g.install_sell);
    if (geo.cost_per_m2 === null && g.status !== "previous_quote") add("UNVERIFIED_RATE", "warn", `Geotextile ${geo.grade} priced at the A5 rate from QU0312: ${g.source}`);
    const gq = geo.area_m2;
    lines.push({ code: "BIDA5", description: `Bidim ${geo.grade} geotextile`, quantity: gq, unit: roundHalfUp(gs, place), amount: money(gq.times(roundHalfUp(gs, place))) });
    if (inp.installed && !inp.fab) {
      lines.push({ code: "GEOINS", description: "Geotextile installation", quantity: gq, unit: roundHalfUp(gi, place), amount: money(gq.times(roundHalfUp(gi, place))) });
    }
  }

  // --- totals, checks
  if (inp.installed && !inp.fab && lines.length < Number(qf.min_lines_installed) && !ex.some((e) => e.code === "NO_DISTANCE")) {
    add("MIN_LINES", "block", "Installed quotes carry at least four lines (liner, installation, site establishment, transport).");
  }
  lines = siteEstablishmentFirst(lines); // site establishment is always the first line
  const sub = sum(lines.map((l) => l.amount));
  const vat = money(sub.times(com.vat));
  const pkgSell = matLine.plus(instLine);
  const gp = pkgSell.minus(costMat);
  const gpPct = pkgSell.gt(0) ? gp.div(pkgSell) : ZERO;
  if (inp.installed && costMat.gt(0) && !minApplied && gpPct.minus(scaleGp).abs().gt("0.001")) {
    add("SCALE_DRIFT", "warn", `Achieved GP ${f2(gpPct.times(100))}% differs from the scale ${f2(scaleGp.times(100))}% by rounding of unit prices.`);
  }
  const projectAbove = D(pr.scope_limits.supplier_project_quote_above_m2);
  if (A.gt(projectAbove)) add("SUPPLIER_PROJECT_QUOTE", "warn", `Over ${pyStr(projectAbove)} m2: ask ${sup.name} for a project price (large orders have been quoted well below list).`);
  if (pkg.gt(com.fx_clause_above)) add("FX_CLAUSE", "warn", "Package above R1,000,000: the approved policy requires an exchange-rate clause (HDPE is about 89% USD-linked).");
  if (inp.mine) add("MINE_SITE", "warn", "Mine site: add P&G, SHE file and induction lines per the Quote Standard; the standard terms carry the P&G wording.");
  add("DRAFT_METHOD", "warn", "Pricing method is a DRAFT proposal, not approved: the owner approves each quote on this method until the addendum is approved.");
  if (pr.split.status.startsWith("ASSUMED")) {
    add("UNVERIFIED_RATE", "warn", `Material/installation split (${f0(f.times(100))}% material share of the combined mark-up) is a placeholder: the total follows the scale, the split between the two lines does not change the total.`);
  }
  if (pr.waste.status === "ASSUMPTION" && !pr.laps) add("UNVERIFIED_RATE", "warn", "Laps and waste curve is an ASSUMPTION in the engine (WA_Y1..5).");
  const blocking = ex.filter((e) => e.severity === "block");
  const stale = ex.filter((e) => e.code === "EXPIRED_RATE");
  const xl = xeroLines(lines);
  const totals = { total_excl_vat: s(sub), vat: s(vat), total_incl_vat: s(sub.plus(vat)) };
  checkTotals(xl, totals);
  return {
    engine: "damtech-hdpe-pricing-DRAFT" as const,
    parameter_version: p.version,
    method_status: "DRAFT_NOT_APPROVED",
    as_of: asOf,
    status: blocking.length ? ("BLOCKED" as const) : ("READY_FOR_OWNER_APPROVAL" as const),
    ready_for_issue: false as const,
    confirm_price_before_sending: stale.length > 0,
    note: "Never issued automatically: owner approval is always required. Xero save as DRAFT only.",
    input: {
      region: inp.region,
      supplier: sup.name,
      thickness_mm: inp.thk_key,
      net_area_m2: s(A),
      installed: inp.installed,
      one_way_km: s(inp.km),
      productivity_m2_day: s(inp.productivity),
      site: inp.site,
      customer: inp.customer,
    },
    material: {
      waste_pct: s(roundHalfUp(waste.times(100), 2)),
      buy_m2: s(buy),
      roll_m2: s(roll),
      rolls,
      rate_per_m2: s(rate),
      rate_source: rateSrc,
      cutting_fee: s(cutFee),
      direct_cost: s(costMat),
      priced_per_roll: inp.per_roll,
      roll_size: `7 m x ${num(roll.div(7))} m (${num(roll)} m²)`,
      roll_kg: rollKg ? s(rollKg) : null,
      kg_per_m2: kgM2 ? s(roundHalfUp(kgM2, 3)) : null,
      total_weight_kg: kgM2 ? s(roundHalfUp(buy.times(kgM2), 0)) : null,
      email_facts:
        inp.per_roll && kgM2 && rollKg
          ? `${rolls} roll(s) of ${inp.thk_key} mm HDPE, each 7 m wide x ${num(roll.div(7))} m long (${num(roll)} m²), about ${num(roundHalfUp(rollKg, 0))} kg per roll, ${num(roundHalfUp(buy.times(kgM2), 0))} kg in total (${num(buy)} m² x ${num(roundHalfUp(kgM2, 3))} kg/m²)`
          : null,
    },
    scale: {
      package_price_before_minimum: s(money(pkg)),
      target_gp_pct: s(roundHalfUp(scaleGp.times(100), 2)),
      combined_markup_pct: s(roundHalfUp(combined.times(100), 2)),
      material_markup_pct: s(roundHalfUp(mMat.times(100), 2)),
      installation_markup_pct: s(roundHalfUp(mInst.times(100), 2)),
      minimum_job_applied: minApplied,
    },
    site_establishment: { days: s(days), productivity_m2_day: s(inp.productivity), amount: s(estLine) },
    transport: { one_way_km: s(inp.km), delivery_km_one_way: s(inp.dkm), loads, amount: s(transportAmt) },
    xero_quote: {
      style: qf.style,
      branding_theme: qf.branding_theme,
      reference: inp.site ? `HDPE ${inp.thk_key} mm liner ${num(A)} m2 - ${inp.site}` : null,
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
      basis: "material plus installation lines against direct material cost; site establishment and transport are charged at policy rates and sit outside the scale",
    },
    terms: { deposit_pct: s(com.deposit.times(100)), validity_days: com.validity_days.toNumber() },
    exceptions: ex,
  };
}
