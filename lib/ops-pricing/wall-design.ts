/**
 * Per-ring wall design for corrugated reservoirs: TypeScript port of
 * `pricing/wall_design.py` (operations repository, r13). Every ring gets the
 * cheapest gauge and bolt pattern that passes yield, bearing, bolt shear, net
 * section and wind buckling. Engineering checks use floats exactly as Python does.
 */
import { pyPow, pyRound, pySum } from "./pyfloat.ts";

type Num = string | number;
export type WallDesignParams = {
  E: Num; corr_depth_mm: Num; kdev: Num; gamma_M: Num; alpha_w: Num; freeboard_m?: Num; third_line_end_lap_m?: Num;
  bolt_d_mm: Num; hole_d_mm: Num; edge_e_mm: Num; phi_bolt: Num; bolt_fuf: Num; bolt_As_mm2: Num; phi_y: Num; phi_net: Num; phi_br: Num;
  bolt_lines: Num; bolts_per_line_min: Num; bolt_pitch_min_mm: Num; rho: Num; g: Num; rho_air: Num; v_b: Num; c_e: Num; gamma_W: Num;
  cp_eq: Num; cp_i: Num; minutes_per_bolt: Num; gamma_L: Num;
  gauges: { key: string; rate: "t08" | "t10"; plies: Num; t: Num; fy: Num; fu: Num; reduction?: Num; allowed?: boolean }[];
};

export type WallRing = {
  ring: number; gauge: string; t_mm: number; plies: number; bolt_lines: number; bolts_per_line: number; sheets: number; end_lap_m: number;
  cut_length_m: number; sheet_m: number; depth_m: number; Nd_kn_m: number; util: number; util_yield: number; util_net: number; util_bolt: number; util_wind: number;
};

export type WallDesign = {
  rings: WallRing[]; sheets_per_ring: number; wall_m: number; wall_m_single: number; wind_rings: number; wind_ring_m: number; p_wind_kpa: number;
  seam_bolts: number; n_10: number; n_double_08: number; n_double_10: number; pattern: string; max_util: number;
};

/** What the wall design needs from the reservoir parameters. */
export type WallInputs = {
  w: WallDesignParams;
  g: { sheet_width: number; row_lap: number; sheet_len: number; end_lap: number };
  rate: (key: string) => number;
  wallM2Pd: number;
};

const f = (v: Num | undefined, dflt = 0) => (v === undefined ? dflt : Number(v));
/** Python `int(math.ceil(x - 1e-9))`. */
const roundupInt = (x: number) => Math.ceil(x - 1e-9);

function lmaxM(t: number, Rmm: number, pWindKpa: number, w: WallDesignParams): number {
  const E = f(w.E);
  const a = f(w.corr_depth_mm) / 2;
  const kdev = f(w.kdev);
  const ext = (E * pyPow(t, 3)) / (6 * a * a * kdev);
  const dth = (E * t * a * a * kdev) / 2;
  return (0.92 * pyPow(ext, 0.25) * pyPow(12 * dth, 0.75)) / (((pWindKpa / 1000) * f(w.gamma_M)) / f(w.alpha_w) * pyPow(Rmm, 1.5)) / 1000;
}

export function designWall(d: number, rows: number, roof: boolean, rateKeys: [string, string], inp: WallInputs): WallDesign {
  const { w, g } = inp;
  const D_ = d;
  const R = D_ / 2;
  const ringH = g.sheet_width;
  const rowLap = g.row_lap;
  const step = ringH - rowLap;
  const H = rows * ringH - (rows - 1) * rowLap - f(w.freeboard_m, 0);
  const circ = Math.PI * D_;
  const sheetLen = g.sheet_len;
  const lap2 = g.end_lap;
  const lap3 = w.third_line_end_lap_m !== undefined ? f(w.third_line_end_lap_m) : lap2;
  const kdev = f(w.kdev);
  const bd = f(w.bolt_d_mm);
  const hole = f(w.hole_d_mm);
  const e = f(w.edge_e_mm);
  const Vb = (f(w.phi_bolt) * 0.62 * f(w.bolt_fuf) * f(w.bolt_As_mm2)) / 1000;
  const phiY = f(w.phi_y);
  const phiNet = f(w.phi_net);
  const phiBr = f(w.phi_br);
  const lines0 = Math.trunc(f(w.bolt_lines));
  const bplMin = Math.trunc(f(w.bolts_per_line_min));
  const bplMax = Math.floor((ringH * 1000) / f(w.bolt_pitch_min_mm) + 0.001);
  const gamW = (f(w.rho) * f(w.g)) / 1000;
  const qP = (0.5 * f(w.rho_air) * pyPow(f(w.v_b), 2) * f(w.c_e)) / 1000;
  const pWind = f(w.gamma_W) * (f(w.cp_eq) + f(w.cp_i) * (roof ? 0 : 1)) * qP;
  const r08 = inp.rate(rateKeys[0]);
  const r10 = inp.rate(rateKeys[1]);
  const curve = inp.rate("curve");
  const boltCost = inp.rate("bolt");
  const pdCost = inp.rate("crew_cost") + inp.rate("wages");
  const wallPd = inp.wallM2Pd;
  const fit = boltCost + (f(w.minutes_per_bolt) / 60 / 8) * pdCost;
  const cands = w.gauges.map((c) => ({
    key: c.key,
    t: f(c.t),
    ply_t: f(c.t) / Math.trunc(f(c.plies)),
    fy: f(c.fy),
    fu: f(c.fu),
    red: c.reduction !== undefined ? f(c.reduction) : 1,
    plies: Math.trunc(f(c.plies)),
    rate: ({ t08: r08, t10: r10 })[c.rate] * Math.trunc(f(c.plies)),
    allowed: c.allowed ?? true,
  }));
  const tMin = Math.min(...cands.filter((c) => c.allowed).map((c) => c.t));
  const nw = Math.max(0, roundupInt(H / lmaxM(tMin, R * 1000, pWind, w)) - 1);
  const Lw = H / (1 + nw);

  const rings: (WallRing & { _cost: number })[] = [];
  for (let ring = 1; ring <= rows; ring++) {
    const h = Math.max(0.0, H - (ring - 1) * step);
    const Nd = f(w.gamma_L) * gamW * h * R;
    let best: (WallRing & { _cost: number }) | null = null;
    for (const c of cands) {
      if (!c.allowed) continue;
      const t = c.t;
      const fu = c.fu * c.red;
      const y = Nd / (phiY * c.fy * c.red * t * kdev);
      const dt = bd / t;
      const C = dt < 10 ? 3.0 : dt <= 22 ? 4 - 0.1 * dt : 1.8;
      const rb = (phiBr * t * fu * Math.min(bd * C, e)) / 1000;
      const need = Math.max(Nd / rb, Nd / Vb) * ringH;
      const ln = roundupInt(need / lines0) > bplMax ? lines0 + 1 : lines0;
      const lap = ln > lines0 ? lap3 : lap2;
      const sheets = roundupInt(circ / (sheetLen - lap));
      const ringm = circ + sheets * lap;
      const bpl = Math.max(bplMin, roundupInt(need / ln));
      const net = Nd / ((phiNet * fu * t * (kdev * 1000 - (hole * bpl) / ringH)) / 1000);
      const wind = Lw / lmaxM(t, R * 1000, pWind, w); // p_cr is proportional to 1 / L
      if (y > 1 || net > 1 || bpl > bplMax || wind > 1) continue;
      const cost = ringm * (c.rate + curve * c.plies) + sheets * ln * bpl * fit + ((c.plies - 1) * circ * step) / wallPd * pdCost;
      const boltU = Nd / ((ln * bpl) / ringH) / Math.min(rb, Vb);
      const cand = {
        ring, gauge: c.key, t_mm: c.ply_t, plies: c.plies, bolt_lines: ln, bolts_per_line: bpl, sheets, end_lap_m: lap,
        cut_length_m: pyRound(circ / sheets + lap, 3), sheet_m: pyRound(ringm, 3), depth_m: pyRound(h, 3), Nd_kn_m: pyRound(Nd, 2),
        util: pyRound(Math.max(y, net, wind, boltU), 2), util_yield: pyRound(y, 2), util_net: pyRound(net, 2), util_bolt: pyRound(boltU, 2),
        util_wind: pyRound(wind, 2), _cost: cost,
      };
      if (best === null || cost < best._cost - 1e-6) best = cand;
    }
    if (best === null) throw new Error(`No wall gauge passes for ring ${ring} of a ${d} m x ${rows} ring tank (Nd ${Nd.toFixed(1)} kN/m)`);
    rings.push(best);
  }
  const out = rings.map(({ _cost, ...r }) => (void _cost, r));
  return {
    rings: out,
    sheets_per_ring: Math.max(...out.map((r) => r.sheets)),
    wall_m: pySum(out.map((r) => r.sheet_m * r.plies)),
    wall_m_single: pySum(out.map((r) => r.sheet_m)),
    wind_rings: nw,
    wind_ring_m: pyRound(nw * circ, 3),
    p_wind_kpa: pyRound(pWind, 3),
    seam_bolts: out.reduce((a, r) => a + r.sheets * r.bolt_lines * r.bolts_per_line, 0),
    n_10: out.filter((r) => r.plies === 1 && r.t_mm > 0.9).length,
    n_double_08: out.filter((r) => r.plies === 2 && r.t_mm < 0.9).length,
    n_double_10: out.filter((r) => r.plies === 2 && r.t_mm > 0.9).length,
    pattern: out.map((r) => r.gauge + (r.bolt_lines !== lines0 ? ` (${r.bolt_lines} lines)` : "")).join(" / "),
    max_util: Math.max(...out.map((r) => r.util)),
  };
}
