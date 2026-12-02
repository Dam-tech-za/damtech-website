/**
 * Roof structure for corrugated reservoirs: TypeScript port of the parts of
 * `pricing/roof_structure.py` (operations repository) that the current
 * reservoir parameter versions use: full-span tapered trusses checked with
 * the r13 "v3" method, and the cheapest roof sheet + truss combination.
 * Older roof schemes (rafters, radial trusses, v1/v2 full span) are refused.
 * Engineering checks use floats exactly as Python does; money is Decimal.
 */
import { D, Dec, R as RM, ZERO } from "./core.ts";
import { degrees, fmtFixed, maxByAbs, pyCos, pyAtan, pyHypot, pyPow, pyRound, pyRoundInt, pySum, pyTan, radians } from "./pyfloat.ts";

type Num = string | number;
type Spec = { type: "lc" | "angle" | "chs" | "flat" | "rod"; dims: Num[]; name: string; price_6m_incl_vat?: Num; rate_r_kg?: Num; bar_price_excl?: Num; bar_m?: Num; tension_only?: boolean };
export type RoofStructureParams = {
  rule: { rafter_deflection_limit_mm: Num; scheme?: string };
  loads: Record<string, Num>;
  loads_high?: Record<string, Num>;
  actual: Record<string, Num>;
  steel: Record<string, Num>;
  prices: Record<string, Num>;
  sections: Record<string, Spec | unknown>;
  roof_sheets: Record<string, { label: string; t_mm: Num; kg_m: Num; rate_key?: string; rate_r_m?: Num; status?: string }>;
  full_span: Record<string, unknown> & {
    checks_v3?: boolean;
    v3: Record<string, unknown>;
    extra_sections?: Record<string, Spec>;
    tie_section: string;
    solid_end?: { plate_kg_per_end?: Num; plate_t_mm?: Num };
  };
};

/** What the roof module needs from the reservoir parameters. */
export type RoofInputs = {
  version: string;
  rs: RoofStructureParams;
  g: Record<string, Dec>;
  rate: (key: string) => Dec;
};

/** `_money`: Decimal of the value's text, quantized half-up to cents. */
const money = (x: Dec) => x.toDecimalPlaces(2, RM.HALF_UP);
/** `_q`: Decimal of a float's repr. */
const q = (x: number) => new Dec(String(x));
const num = (v: Num | undefined) => Number(v);

export type Section = {
  A: number; Ix?: number; Zx?: number; ry?: number; r?: number; t: number; kg_m: Dec; rate_m: Dec | null; bar_price?: Dec; bar_m?: number;
  tension_only: boolean; name: string; key?: string; c?: number; Zmin?: number; k_eff?: number; cost_m?: number;
};

function lipped(h: number, b: number, c: number, t: number) {
  const H = h - t;
  const B = b - t;
  const C = c - t / 2;
  const A = t * (H + 2 * B + 2 * C);
  const Ix = (t * pyPow(H, 3)) / 12 + 2 * B * t * pyPow(H / 2, 2) + 2 * ((t * pyPow(C, 3)) / 12 + C * t * pyPow(H / 2 - C / 2, 2));
  const xb = (((2 * B * t * B) / 2) + 2 * C * t * B) / A;
  const Iy = t * H * pyPow(xb, 2) + 2 * ((t * pyPow(B, 3)) / 12 + B * t * pyPow(B / 2 - xb, 2)) + 2 * C * t * pyPow(B - xb, 2);
  return { A, Ix, Zx: Ix / (h / 2), ry: Math.sqrt(Iy / A), t };
}
const angle = (b: number, t: number) => ({ A: t * (2 * b - t), r: 0.195 * b });
function chs(d: number, t: number) {
  const A = (Math.PI / 4) * (pyPow(d, 2) - pyPow(d - 2 * t, 2));
  const I = (Math.PI / 64) * (pyPow(d, 4) - pyPow(d - 2 * t, 4));
  return { A, r: Math.sqrt(I / A) };
}
const flat = (b: number, t: number) => ({ A: b * t, r: 0.2887 * t });
const rod = (dia: number) => ({ A: (Math.PI * dia * dia) / 4, r: dia / 4 });

/** Effective-width factor of an equal angle's legs in compression. */
export function angleEff(b: number, t: number, fy = 300.0, E = 200000.0): number {
  const lam = (1.052 / Math.sqrt(0.43)) * (b / t) * Math.sqrt(fy / E);
  return lam <= 0.673 ? 1.0 : (1 - 0.22 / lam) / lam;
}

export function angleProps(b: number, t: number) {
  const A = t * (2 * b - t);
  const c = (b * b + b * t - t * t) / (2 * (2 * b - t));
  const Ix = (t * pyPow(b, 3) + (b - t) * pyPow(t, 3)) / 3 - A * c * c;
  return { c, Ix, Zmin: Ix / (b - c) };
}

export function section(spec: Spec): Section {
  const dims = spec.dims.map(Number);
  const base: { A: number; [k: string]: number } =
    spec.type === "lc" ? lipped(dims[0], dims[1], dims[2], dims[3])
      : spec.type === "angle" ? angle(dims[0], dims[1])
        : spec.type === "chs" ? chs(dims[0], dims[1])
          : spec.type === "flat" ? flat(dims[0], dims[1])
            : rod(dims[0]);
  const s: Section = { ...base, t: base.t ?? NaN, kg_m: q(base.A).times(7850).div(1000000), rate_m: null, tension_only: Boolean(spec.tension_only), name: spec.name };
  if (base.t === undefined) delete (s as Partial<Section>).t;
  if (spec.price_6m_incl_vat !== undefined) s.rate_m = D(spec.price_6m_incl_vat).div(new Dec("1.15")).div(6);
  if (spec.rate_r_kg !== undefined) s.rate_m = D(spec.rate_r_kg).times(s.kg_m);
  if (spec.bar_price_excl !== undefined) {
    s.rate_m = D(spec.bar_price_excl).div(D(spec.bar_m ?? 6));
    s.bar_price = D(spec.bar_price_excl);
    s.bar_m = Number(spec.bar_m ?? 6);
  }
  return s;
}

/** cos of the roof slope (`roof_cos`). */
export function roofCos(d: Dec, g: Record<string, Dec>): Dec {
  if ("roof_centre_depth_m" in g) {
    const r = d.div(2);
    const rise = g.roof_centre_depth_m.minus(g.roof_rim_depth_m);
    return r.div(r.times(r).plus(rise.times(rise)).sqrt());
  }
  // math.cos(math.radians(pitch)) as a float, then Decimal of its repr
  return new Dec(String(pyCos(radians(Number(g.roof_pitch_deg)))));
}

function gradeLoads(rs: RoofStructureParams, grade: string): Record<string, Num> {
  if (grade === "standard") return rs.loads;
  if (grade === "high" && rs.loads_high) {
    return { ...rs.loads, ...Object.fromEntries(Object.entries(rs.loads_high).filter(([k]) => k !== "source")) };
  }
  throw new Error(`roof grade '${grade}' is not available in this parameter file`);
}

type Truss = [number, number, number[], number[], number];

/** Designs depend only on the parameter version and these arguments (as `_FS_CACHE` in Python). */
const FS_CACHE = new Map<string, Record<string, unknown> | null>();

/** r13 full-span tapered trusses (`_full_span_v3`), cached. Returns null when nothing passes. */
function fullSpanV3(d: Dec, inp: RoofInputs, sheetKgM: number, grade: string, sheetT: number | null): Record<string, unknown> | null {
  const key = `${inp.version}|${JSON.stringify(inp.rs)}|${d.toString()}|${sheetKgM}|${grade}|${sheetT}`;
  if (!FS_CACHE.has(key)) {
    if (FS_CACHE.size > 500) FS_CACHE.clear();
    FS_CACHE.set(key, fullSpanV3Design(d, inp, sheetKgM, grade, sheetT));
  }
  const hit = FS_CACHE.get(key)!;
  return hit; // shared, like the Python cache: callers only read it
}

function fullSpanV3Design(d: Dec, inp: RoofInputs, sheetKgM: number, grade: string, sheetT: number | null): Record<string, unknown> | null {
  const rs = inp.rs;
  const fs = rs.full_span;
  const L_ = gradeLoads(rs, grade);
  const st = rs.steel;
  const a = rs.actual;
  const [fy, E, phi, nCol, fu, boltD] = ["fy", "E", "phi", "n_col", "fu", "bolt_d"].map((k) => num(st[k]));
  const v3 = fs.v3 as Record<string, Num | boolean | Record<string, string> | undefined>;
  const slMax = num(v3.slenderness_max as Num);
  const cover = num(L_.sheet_cover_m);
  const deadSheet = (sheetKgM * 9.81) / 1000 / cover;
  const dead = deadSheet + num(L_.extra_dead_kpa);
  const imposed = num(L_.imposed_kpa);
  const qd = 1.2 * dead + 1.6 * imposed;
  const qD = 1.2 * dead;
  const qu = 1.3 * num(L_.uplift_kpa) - 0.9 * dead; // net upward when positive
  const qa = deadSheet + num(a.fixings_kpa);
  const point = num(a.point_load_kn);
  const Pf = 1.6 * point;
  const limit = num(rs.rule.rafter_deflection_limit_mm);
  const spanRatio = v3.deflection_span_ratio !== undefined ? num(v3.deflection_span_ratio as Num) : 0;
  const pr = rs.prices;
  const fab = D(pr.fabrication_r_kg);
  const hdg = D(pr.hdg_r_kg);
  const plateRkg = D(pr.plate_4mm_sheet_incl_vat).div(new Dec("1.15")).div(new Dec("2.45").times(new Dec("1.225")).times(new Dec("0.004")).times(7850));
  const extra = fs.extra_sections ?? {};
  const credit = fs.offcut_credit_m !== undefined ? num(fs.offcut_credit_m as Num) : 0;

  const cr = (A: number, r: number, KL: number, k = 1.0) => {
    const lam = (KL / r) * Math.sqrt(fy / (pyPow(Math.PI, 2) * E));
    return (phi * k * A * fy * pyPow(1 + pyPow(lam, 2 * nCol), -1 / nCol)) / 1000;
  };
  const sec = (key: string): Section => {
    const spec = (key in extra ? extra[key] : rs.sections[key]) as Spec;
    const c = section(spec);
    c.key = key;
    c.r = c.r ?? c.ry;
    c.t = Number(spec.dims[spec.dims.length - 1]);
    if (spec.type === "angle") {
      const b = Number(spec.dims[0]);
      const t = Number(spec.dims[1]);
      Object.assign(c, angleProps(b, t));
      c.k_eff = angleEff(b, t, fy, E);
    } else {
      c.k_eff = 1.0;
    }
    c.cost_m = Number(c.rate_m!.plus(c.kg_m.times(fab.plus(hdg))).toString());
    return c;
  };
  const byCost = (xs: Section[]) => xs.map((x, i) => [x, i] as const).sort((p1, p2) => p1[0].cost_m! - p2[0].cost_m! || p1[1] - p2[1]).map(([x]) => x);
  const chords = byCost((v3.chords as unknown as string[]).map(sec));
  const webs = byCost((v3.webs as unknown as string[]).map(sec));
  const tie = sec(fs.tie_section);
  const end = fs.solid_end ?? {};
  const endKg = new Dec(String(end.plate_kg_per_end ?? "1.3"));
  const endT = num(end.plate_t_mm ?? "4");
  const braceOpts = ((fs.bottom_brace_spacing_candidates_m as Num[] | undefined) ?? ["1.2"]).map(Number);
  const R = Number(d.toString()) / 2;
  const rim = num(fs.rim_depth_m as Num);
  const panel = num(fs.panel_m as Num);
  const npan = Math.max(1, Math.ceil(R / panel - 1e-9));
  const p0 = R / npan;
  const ringAngle = Boolean(fs.ring_angle ?? false);
  const equal = v3.truss_layout === "equal_spans";
  const dF = Number(d.toString());

  const sheetOk = (s: number) => {
    if (sheetT === null) return true;
    const amp = num(a.corrugation_depth_mm) / 2;
    const I = ((sheetT * amp * amp) / 2) * num(a.corrugation_length_factor) * 1000; // mm4 per m width
    const qq = deadSheet + imposed;
    const defl = (5 * qq * pyPow(s * 1000, 4)) / (384 * E * I);
    const m = ((1.2 * deadSheet + 1.6 * imposed) * s * s) / 8;
    const fb = (m * 1e6) / (I / amp);
    return defl <= (s * 1000) / num(v3.sheet_span_ratio as Num) && fb <= phi * num(v3.sheet_fy_design as Num);
  };
  const webUtil = (wb: Section, Ft: number, Fc: number, KL: number): number | null => {
    if (Fc > 1e-9 && KL / wb.r! > slMax) return null;
    const ut = Ft / ((phi * wb.A * fy) / 1000);
    const uc = Fc > 1e-9 ? Fc / cr(wb.A, wb.r!, KL, wb.k_eff) : 0.0;
    return ut <= 1 && uc <= 1 ? Math.max(ut, uc) : null;
  };
  const alts = new Map<string, Section>();
  for (const [k, alt] of Object.entries((v3.web_alternatives as Record<string, string> | undefined) ?? {})) alts.set(sec(k).name, sec(alt));
  const altFail = new Set<string>();
  const pickWeb = (Ft: number, Fc: number, KL: number): [Section, number] | null => {
    for (const wb of webs) {
      const u = webUtil(wb, Ft, Fc, KL);
      if (u !== null) {
        const alt = alts.get(wb.name);
        if (alt !== undefined && webUtil(alt, Ft, Fc, KL) === null) altFail.add(wb.name);
        return [wb, u];
      }
    }
    return null;
  };
  const geometry = (dm: number, n: number): [number, number, Truss[]] => {
    const s = equal ? dF / (n + 1) : dF / n;
    const out: Truss[] = [];
    for (let k = 0; k < n; k++) {
      const y = equal ? -R + s * (k + 1) : -R + s * (k + 0.5);
      const rho = Math.sqrt(Math.max(R * R - y * y, 0.0));
      if (rho < 0.3) continue;
      let xs: number[] = [];
      for (let j = 0; j < Math.trunc(rho / p0 + 1e-9) + 1; j++) xs.push(j * p0);
      if (rho - xs[xs.length - 1] > 0.05) xs.push(rho);
      else xs[xs.length - 1] = rho;
      if (xs.length < 2) xs = [0.0, rho];
      const dtr = rim + (dm - rim) * (1 - Math.abs(y) / R);
      const dep = xs.map((x) => rim + (dtr - rim) * (1 - x / rho));
      out.push([y, rho, xs, dep, dtr]);
    }
    return [n, s, out];
  };

  type Ev = {
    tot: { top: number; bot: number; bolts: number; ends: number };
    wlen: Map<string, number>;
    util: Record<string, number>;
    worst: Record<string, number>;
    detail: unknown[];
    up_max: number;
    alt: Record<string, string>;
    _tr?: Truss[];
  };

  const evaluate = (n: number, s: number, trusses: Truss[], ch: Section, bc: Section): Ev | null => {
    altFail.clear();
    const off = (ch.c! + bc.c!) / 1000; // overall depth less this = lever arm between centroids
    const br = (0.67 * 3 * boltD * ch.t * fu) / 1000;
    const cases: [number, number][] = qu > 0 ? [[qd * s, 0.0], [qD * s, Pf], [-qu * s, 0.0]] : [[qd * s, 0.0], [qD * s, Pf]];
    const tot = { top: 0.0, bot: 0.0, bolts: 0, ends: 0 };
    const wlen = new Map<string, number>();
    const util: Record<string, number> = { chord: 0.0, bottom_tension: 0.0, web: 0.0, actual_deflection: 0.0, end_shear: 0.0 };
    const worst: Record<string, number> = { span_m: 0.0, defl_mm: 0.0, rim_down_kn: 0.0, rim_up_kn: 0.0 };
    let upMax = 0.0;
    const detail: unknown[] = [];
    const Ach = (ch.A * bc.A) / (ch.A + bc.A);
    for (const [y, rho, xs, dep] of trusses) {
      const h = dep.map((v) => Math.max(v - off, 0.012));
      const tanA = (h[0] - h[h.length - 1]) / rho;
      const cosA = 1 / Math.sqrt(1 + tanA * tanA);
      const npn = xs.length - 1;
      const capTop = cr(ch.A, ch.r!, ((xs[1] - xs[0]) / cosA) * 1000, ch.k_eff);
      const res = cases.map(([w, P]) => {
        const M = xs.map((x) => (w * (rho * rho - x * x)) / 2 + (P * (rho - x)) / 2);
        const V: number[] = [];
        for (let j = 0; j < npn; j++) V.push((w * (xs[j] + xs[j + 1])) / 2 + P / 2);
        return [w, P, M, V] as const;
      });
      const [, , M0, V0] = res[0];
      const orient: number[] = [];
      for (let j = 0; j < npn - 1; j++) {
        const vw1 = V0[j] - (M0[j] / h[j]) * tanA;
        orient.push(vw1 >= 0 ? 1 : 2);
      }
      const picks: [string, number, number][] = [];
      let topK = 0.0;
      const ribK: string[] = [];
      const dT = new Array(Math.max(npn - 1, 0)).fill(0.0);
      const dC = new Array(Math.max(npn - 1, 0)).fill(0.0);
      const vwAbs = res.map(() => new Array(npn).fill(0.0));
      res.forEach(([w, , M, V], ci) => {
        for (let j = 0; j < npn; j++) {
          const Th = maxByAbs(M[j] / h[j], M[j + 1] / h[j + 1]);
          const mloc = (Math.abs(w) * pyPow(xs[j + 1] - xs[j], 2)) / 10;
          if (Th > 0) {
            const u = Th / cosA / capTop + (mloc * 1e6) / (phi * ch.Zmin! * fy);
            util.chord = Math.max(util.chord, u);
            util.bottom_tension = Math.max(util.bottom_tension, Th / ((phi * bc.A * fy) / 1000));
          } else {
            upMax = Math.max(upMax, -Th);
            util.chord = Math.max(util.chord, -Th / cosA / ((phi * ch.A * fy) / 1000) + (mloc * 1e6) / (phi * ch.Zmin! * fy));
          }
          if (j === npn - 1) {
            vwAbs[ci][j] = Math.abs(V[j]);
            continue;
          }
          let vw: number;
          let F: number;
          if (orient[j] === 1) {
            vw = V[j] - (M[j] / h[j]) * tanA;
            F = (vw * pyHypot(xs[j + 1] - xs[j], h[j + 1])) / h[j + 1];
          } else {
            vw = V[j] - (M[j + 1] / h[j + 1]) * tanA;
            F = (-vw * pyHypot(xs[j + 1] - xs[j], h[j])) / h[j];
          }
          vwAbs[ci][j] = Math.abs(vw);
          dT[j] = Math.max(dT[j], F);
          dC[j] = Math.max(dC[j], -F);
        }
      });
      for (let j = 0; j < npn; j++) {
        const hl = xs[j + 1] - xs[j];
        tot.top += 2 * pyHypot(hl, dep[j] - dep[j + 1]);
        topK += 2 * pyHypot(hl, dep[j] - dep[j + 1]);
        if (j === npn - 1) {
          const Vend = Math.max(...res.map((r_) => Math.abs(r_[3][j])));
          util.end_shear = Math.max(util.end_shear, Vend / ((phi * 0.6 * fy * endT * dep[j] * 1000) / 1000));
          picks.push(["solid", 0.0, Vend]);
          continue;
        }
        const ln = pyHypot(hl, orient[j] === 1 ? h[j + 1] : h[j]);
        const pk = pickWeb(dT[j], dC[j], ln * 1000);
        if (pk === null) return null;
        util.web = Math.max(util.web, pk[1]);
        const cut = pyHypot(hl, orient[j] === 1 ? dep[j + 1] : dep[j]);
        picks.push([pk[0].name, cut, Math.max(dT[j], dC[j])]);
        wlen.set(pk[0].name, (wlen.get(pk[0].name) ?? 0.0) + 2 * cut);
      }
      for (let i = 0; i < npn; i++) {
        let Ft = 0.0;
        let Fc = 0.0;
        res.forEach(([w, P, M], ci) => {
          const node = Math.abs(w) * p0; // tributary load of one node
          if (i === 0) {
            const F = ((2 * M[0]) / h[0]) * tanA - (w * p0 + P); // + = tension
            Ft = Math.max(Ft, F);
            Fc = Math.max(Fc, -F);
          } else {
            const Fv = Math.max(vwAbs[ci][i - 1], vwAbs[ci][i]) + node;
            Ft = Math.max(Ft, Fv);
            Fc = Math.max(Fc, Fv);
          }
        });
        const pk = pickWeb(Ft, Fc, h[i] * 1000);
        if (pk === null) return null;
        util.web = Math.max(util.web, pk[1]);
        const mult = i === 0 ? 1 : 2;
        wlen.set(pk[0].name, (wlen.get(pk[0].name) ?? 0.0) + mult * dep[i]);
        ribK.push(pk[0].name);
      }
      let acc = 0.0;
      for (let j = 0; j < npn; j++) {
        const xm = (xs[j] + xs[j + 1]) / 2;
        const hm = ((h[j] + h[j + 1]) / 2) * 1000;
        const Ma = ((qa * s * (rho * rho - xm * xm)) / 2) * 1e6 + (((point * 1000 * (rho - xm)) / 2) * 1000);
        acc += ((Ma * (((rho - xm) / 2) * 1000)) / (E * 0.75 * Ach * hm * hm)) * (xs[j + 1] - xs[j]) * 1000;
      }
      const dact = 2 * acc;
      const limK = spanRatio ? Math.max(limit, (2 * rho * 1000) / spanRatio) : limit;
      util.actual_deflection = Math.max(util.actual_deflection, dact / limK);
      if (dact > worst.defl_mm) Object.assign(worst, { defl_mm: dact, span_m: 2 * rho, defl_limit_mm: limK });
      const Vr = Math.max(qd * s * rho, qD * s * rho + Pf / 2);
      const Vru = Math.max(qu, 0.0) * s * rho;
      worst.rim_down_kn = Math.max(worst.rim_down_kn, Vr);
      worst.rim_up_kn = Math.max(worst.rim_up_kn, Vru);
      tot.bolts += 2 * Math.max(2, Math.ceil(Math.max(Vr, Vru) / br));
      tot.bot += 2 * rho;
      tot.ends += 2;
      detail.push({
        y_m: pyRound(y, 3),
        span_m: pyRound(2 * rho, 3),
        top_chord_m: pyRound(topK, 3),
        nodes_m: xs.map((x) => pyRound(x, 3)),
        depths_mm: dep.map((v) => pyRoundInt(v * 1000)),
        ribs: ribK,
        panels: picks.map(([nm, lg, fv], jj) => ({
          web: nm,
          len_mm: pyRoundInt(lg * 1000),
          force_kn: pyRound(fv, 1),
          dir: nm === "solid" ? "" : orient[jj] === 1 ? "down to centre" : "down to rim",
        })),
      });
    }
    if (Math.max(...Object.values(util)) > 1.0) return null;
    const alt: Record<string, string> = {};
    for (const nm of wlen.keys()) if (alts.has(nm) && !altFail.has(nm)) alt[nm] = alts.get(nm)!.name;
    return { tot, wlen, util, worst, detail, up_max: upMax, alt };
  };

  const finish = (n: number, s: number, ev: Ev, ch: Section, bc: Section, bs: number) => {
    const Lmax = Math.max(...ev._tr!.map((t) => t[1])) * 2;
    const KL = Math.min(bs, Lmax) * 1000;
    const util = { ...ev.util };
    if (ev.up_max > 0) {
      if (KL / bc.r! > slMax) return null;
      util.uplift_chord = ev.up_max / cr(bc.A, bc.r!, KL, bc.k_eff);
      if (util.uplift_chord > 1) return null;
    } else {
      util.uplift_chord = 0.0;
    }
    const { tot, wlen } = ev;
    const lines: number[] = [];
    if (bs < 2 * R) {
      const k = Math.trunc(R / bs + 1e-9);
      for (let i = -k; i < k + 1; i++) if (Math.abs(bs * i) < R - 0.05) lines.push(bs * i);
    }
    const tieM = pySum(lines.map((x) => 2 * Math.sqrt(R * R - x * x)));
    const tieBolts = lines.reduce((acc, x) => acc + Math.max(2, Math.ceil((2 * Math.sqrt(R * R - x * x)) / s)) + 2, 0);
    const kg = (m: number, sc: Section) => q(m).times(sc.kg_m);
    const ringM = ringAngle ? Math.PI * dF : 0.0;
    const angleM = tot.top + ringM;
    const byname = new Map(webs.map((wb) => [wb.name, wb] as const));
    let webKg = ZERO;
    for (const [nm, m] of wlen) webKg = webKg.plus(kg(m, byname.get(nm)!));
    const kgBlk = kg(angleM, ch).plus(kg(tot.bot, bc)).plus(webKg).plus(kg(tieM, tie)).plus(endKg.times(new Dec(tot.ends)));
    const bars = (m: number, sc: Section) =>
      sc.bar_price !== undefined ? new Dec(Math.max(1, Math.ceil((m - credit) / sc.bar_m! - 1e-9))).times(sc.bar_price) : q(m).times(sc.rate_m!);
    const chordM = new Map<string, number>();
    for (const [sc, m] of [[ch, angleM], [bc, tot.bot]] as const) chordM.set(sc.name, (chordM.get(sc.name) ?? 0.0) + m);
    const allm = new Map(chordM);
    for (const [nm, m] of wlen) allm.set(nm, (allm.get(nm) ?? 0.0) + m);
    const secs = new Map<string, Section>([...byname, [ch.name, ch], [bc.name, bc]]);
    const steel = new Map<string, Dec>();
    for (const [nm, m] of allm) steel.set(nm, bars(m, secs.get(nm)!));
    let chordCost = ZERO;
    for (const nm of chordM.keys()) chordCost = chordCost.plus(steel.get(nm)!.times(new Dec(String(chordM.get(nm)! / allm.get(nm)!))));
    let steelTotal = ZERO;
    for (const v of steel.values()) steelTotal = steelTotal.plus(v);
    const webCost = steelTotal.minus(chordCost);
    const cost: Record<string, Dec> = {
      chords: chordCost,
      diagonals_and_uprights: webCost,
      bottom_chord_ties: q(tieM).times(tie.rate_m!),
      end_plates: endKg.times(new Dec(tot.ends)).times(plateRkg),
      fabrication: kgBlk.times(fab),
      galvanizing: kgBlk.times(hdg),
      bolts: new Dec(tot.bolts + tieBolts).times(D(pr.bolt_set)),
    };
    const sortedW = [...wlen].sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0));
    let total = ZERO;
    for (const v of Object.values(cost)) total = total.plus(v);
    return {
      n,
      spacing: s,
      chord: bc === ch ? ch.name : `top ${ch.name}, bottom ${bc.name}`,
      web: sortedW.map(([nm, m]) => `${nm} ${fmtFixed(m, 1)} m`).join(" + "),
      util,
      worst: ev.worst,
      cost,
      kg: kgBlk,
      brace_spacing: bs,
      tie_m: pyRound(tieM, 1),
      total,
      detail: ev.detail,
      tie_lines_m: lines.map((x) => pyRound(x, 3)),
      top_chord: ch.name,
      bottom_chord: bc.name,
      tie: tie.name,
      rib: webs[0].name,
      web_m: Object.fromEntries(sortedW.map(([nm, m]) => [nm, pyRound(m, 1)])),
      alt: ev.alt,
      bolts_rim: tot.bolts,
      bolts_tie: tieBolts,
      ends: tot.ends,
      top_m: pyRound(tot.top, 1),
      bot_m: pyRound(tot.bot, 1),
    };
  };

  let dm = num(fs.centre_depth_start_m as Num);
  for (const [lo, hi, dmin] of (fs.min_centre_depth_rules as Num[][] | undefined) ?? []) {
    if (num(lo) <= dF && dF <= num(hi)) dm = Math.max(dm, num(dmin));
  }
  const step = num(fs.depth_step_m as Num);
  let dmax = Math.min(num(fs.centre_depth_max_m as Num), rim + R * pyTan(radians(num(v3.max_slope_deg as Num))));
  if (v3.min_slope_deg !== undefined) {
    dm = Math.max(dm, Math.ceil((rim + R * pyTan(radians(num(v3.min_slope_deg as Num)))) / step - 1e-9) * step);
    dmax = Math.max(dmax, dm);
  }
  let reach = num((fs.depth_search_beyond_first_m as Num | undefined) ?? "0.60");
  if (fs.depth_200_max_dia_m !== undefined && dF <= num(fs.depth_200_max_dia_m as Num)) reach = 0.0;
  const spacings: number[] = [];
  for (const sp of (fs.spacing_candidates_m as Num[]).map(Number)) {
    let n = equal ? Math.max(1, Math.ceil(dF / sp - 1e-9) - 1) : Math.max(2, Math.ceil(dF / sp - 1e-9));
    if (equal && v3.odd_truss_count && n % 2 === 0) n += 1; // a truss on the centre line carries the ridge
    if (sheetOk(equal ? dF / (n + 1) : dF / n) && !spacings.includes(n)) spacings.push(n);
  }
  let first: number | null = null;
  let best: ReturnType<typeof finish> | null = null;
  let bestDm: number | null = null;
  const half = new Dec("0.005");
  while (dm <= dmax + 1e-9 && (first === null || dm <= first + reach + 1e-9)) {
    for (const n of spacings) {
      const [n_, s, trusses] = geometry(dm, n);
      for (const ch of chords) {
        for (const bc of fs.bottom_chord_independent ? chords : [ch]) {
          const ev = evaluate(n_, s, trusses, ch, bc);
          if (ev === null) continue;
          ev._tr = trusses;
          for (const bs of braceOpts) {
            const e = finish(n_, s, ev, ch, bc, bs);
            if (e === null) continue;
            if (first === null) first = dm;
            if (best === null || e.total.lt(best.total.minus(half))) {
              best = e;
              bestDm = dm;
            }
          }
        }
      }
    }
    dm = pyRound(dm + step, 4);
  }
  if (best === null || bestDm === null || first === null) return null;
  const u = best.util;
  const utilVals = Object.values(u);
  return {
    scheme: "full_span",
    trusses: best.n,
    truss_spacing_m: pyRound(best.spacing, 2),
    depth_centre_mm: pyRoundInt(bestDm * 1000),
    depth_rim_mm: pyRoundInt(rim * 1000),
    depth_needed_first_mm: pyRoundInt(first * 1000),
    chord: best.chord,
    diagonal: best.web,
    fly_brace: "",
    purlin: "",
    roof_grade: grade,
    uplift_kpa: L_.uplift_kpa,
    imposed_kpa: L_.imposed_kpa,
    purlins_used: false,
    ring_angle: ringAngle,
    purlin_lines: 0,
    longest_span_m: pyRound(2 * R, 2),
    rim_reaction_down_kn: pyRound(best.worst.rim_down_kn, 1),
    rim_reaction_up_kn: pyRound(best.worst.rim_up_kn, 1),
    defl_actual_mm: pyRound(best.worst.defl_mm, 1),
    defl_limit_mm: pyRound(best.worst.defl_limit_mm ?? limit, 1),
    bottom_brace_spacing_m: best.brace_spacing,
    bottom_tie_m: best.tie_m,
    truss_detail: best.detail,
    tie_lines_m: best.tie_lines_m,
    top_chord: best.top_chord,
    bottom_chord: best.bottom_chord,
    tie_section: best.tie,
    rib_section: best.rib,
    panel_m: pyRound(p0, 4),
    web_m: best.web_m,
    web_alternative: best.alt,
    top_chord_m: best.top_m,
    bottom_chord_m: best.bot_m,
    rim_angle_m: ringAngle ? pyRound(Math.PI * dF, 1) : 0.0,
    bolts_rim: best.bolts_rim,
    bolts_tie: best.bolts_tie,
    end_plates: best.ends,
    rim_drop_mm: pyRoundInt(num((v3.rim_drop_m as Num | undefined) ?? 0) * 1000),
    slope_deg: pyRound(degrees(pyAtan((bestDm - rim) / R)), 1),
    design_method: "v3",
    utilisation: Object.fromEntries(Object.entries(u).map(([k, v]) => [k, pyRound(v, 2)])),
    max_util: pyRound(Math.max(...utilVals), 2),
    pass: true,
    steel_kg: best.kg.toDecimalPlaces(0, RM.HALF_EVEN).toFixed(0),
    cost_lines: Object.fromEntries(Object.entries(best.cost).map(([k, v]) => [k, money(v).toFixed(2)])),
    cost: money(best.total),
  };
}

/** Cheapest roof sheet + full-span truss that passes (`select_and_cost`, full-span scheme only). */
export function selectAndCost(d: Dec, inp: RoofInputs, grade = "standard"): Record<string, unknown> {
  const rs = inp.rs;
  if (rs.rule.scheme !== "full_span" || !rs.full_span.checks_v3) {
    throw new Error(`parameter version ${inp.version} uses an older roof scheme that the TypeScript engine does not support`);
  }
  const g = inp.g;
  const roofM2 = new Dec("3.14159265358979323846264338327950288419716939937510582097494").times(d).times(d).div(4).div(roofCos(d, g));
  const screws = new Dec(Math.ceil(Number(roofM2.toString()) * Number(g.roof_screws_m2.toString()))).times(inp.rate("roof_screw"));
  const cover = g.roof_sheet_cover ?? g.sheet_width.minus(g.end_lap);
  let roofM = roofM2.div(cover).times(new Dec(1).plus(g.roof_waste));
  roofM = roofM.times(10).toDecimalPlaces(0, RM.CEILING).div(10);
  const sheets = Object.entries(rs.roof_sheets).map(([key, sh]) => ({
    key,
    label: sh.label,
    t: Number(sh.t_mm),
    kg_m: Number(sh.kg_m),
    rate: sh.rate_key !== undefined ? inp.rate(sh.rate_key) : D(sh.rate_r_m),
    rate_key: sh.rate_key ?? null,
    status: sh.status ?? null,
  }));
  const options: { sheet: (typeof sheets)[number]; truss: Record<string, unknown>; struct_cost: Dec; total: Dec }[] = [];
  for (const sh of sheets) {
    const sheetCost = roofM.times(sh.rate);
    const fsr = fullSpanV3(d, inp, sh.kg_m, grade, sh.t);
    if (fsr) options.push({ sheet: sh, truss: fsr, struct_cost: fsr.cost as Dec, total: sheetCost.plus(fsr.cost as Dec).plus(screws) });
  }
  if (!options.length) throw new Error(`No roof option passes for ${d.toFixed()} m`);
  let best = options[0];
  for (const o of options.slice(1)) if (o.total.lt(best.total)) best = o;
  const sh = best.sheet;
  const { scheme: _scheme, ...truss } = best.truss;
  void _scheme;
  return {
    scheme: "full_span",
    sheet_key: sh.key,
    sheet_label: sh.label,
    sheet_rate: sh.rate,
    sheet_rate_key: sh.rate_key,
    sheet_status: sh.status,
    deflection_limit_mm: num(rs.rule.rafter_deflection_limit_mm),
    options_checked: options.length,
    struct_cost: money(best.struct_cost),
    roof_cost: money(best.total),
    ...truss,
  };
}
