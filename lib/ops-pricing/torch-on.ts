/**
 * Bitumen torch-on pricing: TypeScript port of `pricing/torch_on_pricing.py`
 * (operations repository). Policy text: `policies/11-torch-on-pricing-method-DRAFT.md`.
 * Same inputs, same output shape, same cents. Never issues a quote.
 */
import {
  addDays,
  ceilInt,
  checkTotals,
  D,
  Dec,
  dropNulls,
  f0,
  f2,
  familyParams,
  InputError,
  interpLog,
  max,
  money,
  num,
  ONE,
  PI,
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
  "customer", "site", "quote_number", "rfq_id", "thickness_mm", "installed", "one_way_km", "region", "net_area_m2",
  "dam_diameter_m", "dam_height_m", "dam_length_m", "dam_width_m", "wall_top_m", "coating", "coating_litres", "truck_km_one_way",
]);

type RollSpec = {
  cost: string | number | null;
  roll_m2: string | number;
  width_m?: string | number;
  length_m?: string | number;
  side_lap_m?: string | number | null;
  end_lap_m?: string | number;
  quote_date: string;
  validity_days: string | number;
  code: string;
  quote_ref?: string;
  roll_size?: string;
  description: string;
  item_code: string;
  note?: string;
};
type CoatingComponent = { share: string | number; cost: string | number; pack_litres: string | number; quote_date: string; validity_days: string | number; code: string; quote_ref: string };
type TorchMaterials = {
  supplier: string;
  rolls: Record<string, RollSpec>;
  coating_mix: { components: CoatingComponent[]; litres_per_m2: string | number; item_code: string; description: string };
  wall_top_m?: string | number | null;
  line_basis?: string;
};

export function loadTorchOnParameters(raw: unknown): FamilyParams {
  return familyParams(raw as Parameters<typeof familyParams>[0]);
}

function area(raw: Record<string, unknown>, wallTop: Dec | null): [Dec, string] {
  const numIn = (k: string, lo: Dec, hi: Dec) => {
    let x: Dec;
    try {
      x = D(raw[k]);
    } catch {
      throw new InputError(`'${k}' must be a number`);
    }
    if (!(lo.lte(x) && x.lte(hi))) throw new InputError(`'${k}' must be between ${pyStr(lo)} and ${pyStr(hi)}`);
    return x;
  };
  if ("net_area_m2" in raw) return [numIn("net_area_m2", new Dec(1), new Dec(1000000)), "entered area"];
  if ("dam_diameter_m" in raw) {
    const d = numIn("dam_diameter_m", new Dec("0.5"), new Dec(200));
    const h = numIn("dam_height_m", new Dec("0.1"), new Dec(50));
    const wt = wallTop ?? ZERO;
    const a = PI.times(d.div(2).pow(2)).plus(PI.times(d).times(h)).plus(PI.times(d).times(wt));
    return [roundHalfUp(a, 2), `circular dam: floor + wall ${pyStr(d)} m x ${pyStr(h)} m` + (wt.gt(0) ? ` + ${pyStr(wt)} m wall top` : "")];
  }
  if ("dam_length_m" in raw) {
    const l = numIn("dam_length_m", new Dec("0.5"), new Dec(1000));
    const w = numIn("dam_width_m", new Dec("0.5"), new Dec(1000));
    const h = numIn("dam_height_m", new Dec("0.1"), new Dec(50));
    const wt = wallTop ?? ZERO;
    return [
      roundHalfUp(l.times(w).plus(new Dec(2).times(l.plus(w)).times(h.plus(wt))), 2),
      `rectangular dam: floor + walls ${pyStr(l)} m x ${pyStr(w)} m x ${pyStr(h)} m` + (wt.gt(0) ? ` + ${pyStr(wt)} m wall top` : ""),
    ];
  }
  throw new InputError("give net_area_m2, or dam_diameter_m and dam_height_m, or dam_length_m, dam_width_m and dam_height_m");
}

export function priceTorchOn(rawInput: Record<string, unknown>, p: FamilyParams, asOf: string) {
  if (typeof rawInput !== "object" || rawInput === null || Array.isArray(rawInput)) throw new InputError("input must be a JSON object");
  const raw = dropNulls(rawInput); // a null field counts as not given
  rejectUnknown(raw, ALLOWED);
  const mats = (p.raw as unknown as { materials: TorchMaterials }).materials;
  const { com, site: siteP } = p;
  const ex: EngineException[] = [];
  const add = (code: string, severity: Severity, message: string) => ex.push({ code, severity, message });

  const region = String(raw.region ?? "pretoria").toLowerCase();
  if (!(region in p.share)) throw new InputError("'region' must be 'pretoria' or 'cape'");
  const thk = D(raw.thickness_mm ?? 3).toFixed();
  if (!(thk in mats.rolls)) throw new InputError("'thickness_mm' must be 3 or 4");
  const installed = truthy(raw.installed);
  let km: Dec, tkm: Dec;
  try {
    km = D(raw.one_way_km ?? 0);
    tkm = D(raw.truck_km_one_way ?? 0);
  } catch {
    throw new InputError("distances must be numbers");
  }
  if (!(km.gte(0) && km.lte(3000)) || !(tkm.gte(0) && tkm.lte(3000))) throw new InputError("distances must be between 0 and 3000 km");
  // r6: concrete reservoirs have walls of about 300 mm; the wall top is covered too
  const wtDefault = mats.wall_top_m;
  const wt = raw.wall_top_m !== undefined ? D(raw.wall_top_m) : wtDefault !== undefined && wtDefault !== null ? D(wtDefault) : null;
  if (wt !== null && !(wt.gte(0) && wt.lte(1))) throw new InputError("'wall_top_m' must be between 0 and 1");
  const [A, areaBasis] = area(raw, wt);

  // --- material
  const spec = mats.rolls[thk];
  let rollM2: Dec, rollCost: Dec, rolls: number, waste: Dec;
  if (spec.cost === null || spec.cost === undefined) {
    add("MISSING_RATE", "block", `${thk} mm torch-on has no current price on file: ${spec.note ?? ""}`);
    [rollM2, rollCost, rolls, waste] = [new Dec(15), ZERO, 0, ZERO];
  } else {
    rollM2 = D(spec.roll_m2);
    rollCost = D(spec.cost);
    if (spec.side_lap_m !== undefined && spec.side_lap_m !== null) {
      // r6: each roll covers (width - side lap) x (length - end lap)
      const eff = D(spec.width_m).minus(D(spec.side_lap_m)).times(D(spec.length_m).minus(D(spec.end_lap_m)));
      waste = rollM2.div(eff).minus(ONE);
      rolls = ceilInt(A.div(eff));
    } else {
      waste = interpLog(A, p.waste);
      rolls = ceilInt(A.times(ONE.plus(waste)).div(rollM2));
    }
    const expiry = addDays(spec.quote_date, Number(spec.validity_days));
    if (expiry < asOf) {
      add("EXPIRED_RATE", "warn", `${mats.supplier} ${spec.code} R${pyStr(rollCost)} (${spec.quote_ref}) expired ${expiry}: priced on the expired rate; confirm the current price before the quote is sent.`);
    }
  }
  const costRolls = money(new Dec(rolls).times(rollCost));
  const mix = mats.coating_mix;
  const perLitre = sum(mix.components.map((c) => D(c.share).times(D(c.cost)).div(D(c.pack_litres))));
  let litres = ZERO;
  let costCoat = ZERO;
  if (raw.coating !== false) {
    if (raw.coating_litres !== undefined) {
      litres = D(raw.coating_litres);
      if (litres.lt(1)) throw new InputError("'coating_litres' must be at least 1");
    } else {
      litres = new Dec(ceilInt(A.times(D(mix.litres_per_m2))));
      add("COVERAGE_ASSUMED", "info", `Coating mix: ${pyStr(litres)} L at 1 L per ${pyStr(ONE.div(D(mix.litres_per_m2)))} m2 (primer and silver coat 50/50).`);
    }
    for (const c of mix.components) {
      const expiry = addDays(c.quote_date, Number(c.validity_days));
      if (expiry < asOf) {
        add("EXPIRED_RATE", "warn", `${mats.supplier} ${c.code} R${String(c.cost)} (${c.quote_ref}) expired ${expiry}: priced on the expired rate; confirm the current price before the quote is sent.`);
      }
    }
    costCoat = money(litres.times(perLitre));
  }
  const costMat = costRolls.plus(costCoat);

  // --- the package price on the sliding scale
  let pkg = ZERO;
  let scaleGp = ZERO;
  if (costMat.gt(0)) {
    pkg = solvePackagePrice(costMat, p);
    scaleGp = targetGp(pkg, p);
  }
  const combined = costMat.gt(0) ? pkg.div(costMat).minus(ONE) : ZERO;
  const f = p.share[region];
  let mMat = combined.times(f);
  let mInst = combined.times(ONE.minus(f));
  if (!installed) {
    mMat = combined;
    mInst = ZERO;
  }
  let minApplied = false;
  let matTotal = money(costMat.times(ONE.plus(mMat)));
  let instSell = installed ? money(costMat.times(mInst)) : ZERO;
  if (installed && costMat.gt(0) && matTotal.plus(instSell).lt(com.min_installed_job)) {
    minApplied = true;
    instSell = com.min_installed_job.minus(matTotal);
    add("MIN_JOB", "info", `Package below the R${pyStr(com.min_installed_job)} minimum installed job: installation line raised to reach it.`);
  }
  if (!installed && costMat.gt(0) && matTotal.lt(com.min_supply_job)) {
    minApplied = true;
    matTotal = com.min_supply_job;
    add("MIN_JOB", "info", `Supply below the R${pyStr(com.min_supply_job)} minimum material job: raised to the minimum.`);
  }

  const lines: Line[] = [];
  let rollSell = costMat.gt(0) ? money(costRolls.times(ONE.plus(mMat))) : ZERO;
  const coatSell = costCoat.gt(0) ? money(costCoat.times(ONE.plus(mMat))) : ZERO;
  if (!installed && minApplied) rollSell = matTotal.minus(coatSell);
  const perM2 = mats.line_basis === "m2" && A.gt(0); // r7: quote per m2, name the rolls
  const place = com.round_unit_price_places.toNumber();
  const qtyOne = Boolean((p.raw.quote_format as Record<string, unknown>).line_qty_one);
  if (rolls) {
    const desc = thk !== "3" ? spec.description.replaceAll("3 mm", `${thk} mm`) : spec.description;
    if (perM2) {
      const unit = roundHalfUp(rollSell.div(A), place);
      if (qtyOne) {
        // r8: qty 1, bought m2 in the description
        const amt = money(A.times(unit));
        lines.push({ code: spec.item_code, description: `${desc} (${rolls} rolls of ${spec.roll_size ?? "None"}, ${num(new Dec(rolls).times(rollM2))} m²)`, quantity: ONE, unit: amt, amount: amt });
      } else {
        lines.push({ code: spec.item_code, description: `${desc} (${rolls} rolls of ${spec.roll_size ?? "None"})`, quantity: A, unit, amount: money(A.times(unit)) });
      }
    } else {
      const unit = roundHalfUp(rollSell.div(new Dec(rolls)), 2);
      lines.push({ code: spec.item_code, description: desc, quantity: new Dec(rolls), unit, amount: money(new Dec(rolls).times(unit)) });
    }
  }
  if (litres.gt(0)) {
    const cunit = roundHalfUp(coatSell.div(litres), 2);
    lines.push({ code: mix.item_code, description: mix.description, quantity: litres, unit: cunit, amount: money(litres.times(cunit)) });
  }
  let instLine = ZERO;
  if (installed) {
    instLine = instSell;
    if (perM2) {
      const iunit = roundHalfUp(instSell.div(A), place);
      instLine = money(A.times(iunit));
      if (qtyOne) {
        lines.push({ code: "002", description: `Installation of torch-on membrane (${num(new Dec(rolls).times(rollM2))} m²)`, quantity: ONE, unit: instLine, amount: instLine });
      } else {
        lines.push({ code: "002", description: "Installation of torch-on membrane", quantity: A, unit: iunit, amount: instLine });
      }
    } else {
      lines.push({ code: "002", description: "Installation of torch-on membrane", quantity: ONE, unit: instSell, amount: instSell });
    }
  }
  void instLine;

  // --- site establishment and transport (outside the scale)
  let days = ZERO;
  if (installed) {
    const step = siteP.day_step;
    days = max(siteP.min_days, roundUp(A.div(siteP.production_m2_day).div(step), 0).times(step));
    lines.push({ code: "005", description: "Site establishment (days)", quantity: days, unit: siteP.day_rate, amount: money(days.times(siteP.day_rate)) });
    if (km.gt(siteP.refer_km_one_way)) add("REFER_REMOTE", "block", `Site ${pyStr(km)} km one way is over ${pyStr(siteP.refer_km_one_way)} km: refer to the owner.`);
    add("PRODUCTION_ASSUMED", "info", `Site days use ${pyStr(siteP.production_m2_day)} m2 per day (placeholder until the crew diary).`);
  }
  const crewRate = trDec(p, "crew_rate_per_km_return");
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
  const minLines = Number((p.raw.quote_format as Record<string, unknown>).min_lines_installed);
  if (installed && lines.length < minLines && !ex.some((e) => e.code === "NO_DISTANCE")) add("MIN_LINES", "block", "Installed quotes carry at least four lines.");

  const sorted = siteEstablishmentFirst(lines);
  const sub = sum(sorted.map((l) => l.amount));
  const vat = money(sub.times(com.vat));
  const pkgSell = sum(sorted.filter((l) => !["005", "003", "004"].includes(l.code)).map((l) => l.amount));
  const gp = pkgSell.minus(costMat);
  const gpPct = pkgSell.gt(0) ? gp.div(pkgSell) : ZERO;
  if (installed && costMat.gt(0) && !minApplied && gpPct.minus(scaleGp).abs().gt("0.002")) {
    add("SCALE_DRIFT", "warn", `Achieved GP ${f2(gpPct.times(100))}% differs from the scale ${f2(scaleGp.times(100))}% by rounding of unit prices.`);
  }
  const projectAbove = D(p.raw.scope_limits.supplier_project_quote_above_m2);
  if (A.gt(projectAbove)) add("SUPPLIER_PROJECT_QUOTE", "warn", `Over ${pyStr(projectAbove)} m2: ask ${mats.supplier} for a project price.`);
  add("SPLIT", "info", `Material/installation split as HDPE (${f0(f.times(100))}% of the mark-up on the material lines, the rest on installation); the total follows the 40-45% GP scale.`);
  const blocking = ex.filter((e) => e.severity === "block");
  const stale = ex.filter((e) => e.code === "EXPIRED_RATE");
  const qf = p.raw.quote_format as { style: string; branding_theme: string };
  const xl = xeroLines(sorted);
  const totals = { total_excl_vat: s(sub), vat: s(vat), total_incl_vat: s(sub.plus(vat)) };
  checkTotals(xl, totals);
  return {
    engine: "damtech-torch-on-pricing" as const,
    parameter_version: p.version,
    method_status: "APPROVED_31_OCT_2026_RATES_FLAGGED",
    as_of: asOf,
    status: blocking.length ? ("BLOCKED" as const) : ("READY_FOR_OWNER_APPROVAL" as const),
    ready_for_issue: false as const,
    confirm_price_before_sending: stale.length > 0,
    note: "Never issued automatically: owner approval is always required. Xero save as DRAFT only, Linings template.",
    input: { thickness_mm: thk, net_area_m2: s(A), area_basis: areaBasis, installed, one_way_km: s(km), region, site: String(raw.site ?? ""), customer: String(raw.customer ?? "") },
    material: {
      waste_pct: s(roundHalfUp(waste.times(100), 2)),
      rolls,
      roll_m2: s(rollM2),
      roll_size: spec.roll_size ?? null,
      roll_cost: s(rollCost),
      cost_rolls: s(costRolls),
      cost_coatings: s(costCoat),
      coating_litres: s(litres),
      coating_cost_per_litre: s(roundHalfUp(perLitre, 4)),
      direct_cost: s(costMat),
      rate_source: spec.quote_ref ?? null,
    },
    scale: {
      package_price_before_minimum: s(money(pkg)),
      target_gp_pct: s(roundHalfUp(scaleGp.times(100), 2)),
      combined_markup_pct: s(roundHalfUp(combined.times(100), 2)),
      material_markup_pct: s(roundHalfUp(mMat.times(100), 2)),
      installation_markup_pct: s(roundHalfUp(mInst.times(100), 2)),
      minimum_job_applied: minApplied,
    },
    site_establishment: { days: s(days), production_m2_day: s(siteP.production_m2_day), amount: s(money(days.times(siteP.day_rate))) },
    transport: { one_way_km: s(km), truck_km_one_way: s(tkm), amount: s(transport) },
    xero_quote: {
      style: qf.style,
      branding_theme: qf.branding_theme,
      reference: raw.site ? `Torch-on ${thk} mm ${s(A)} m2 - ${String(raw.site)}` : null,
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
      basis: "rolls, coatings and installation lines against direct material cost; site establishment and transport sit outside the scale",
    },
    terms: { deposit_pct: s(com.deposit.times(100)), validity_days: com.validity_days.toNumber() },
    exceptions: ex,
  };
}
