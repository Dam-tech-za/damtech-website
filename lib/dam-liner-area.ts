/**
 * Dam liner area: the method Damtech quotes with (operations pricing/pvc_pricing.py,
 * parameters r8, owner-approved; earth-dam anchor trench from 4 Dec 2026). Shared by the public Dam Lining
 * Area calculator and the dam liner size guide so the website matches quotes.
 *
 * - Dam surface (what a per-m² rate applies to) = floor + perimeter x (wall length + top allowance).
 *   Top allowance: earth dams run 1 m into an anchor trench around the top; round and
 *   straight-walled dams have a 0.3 m fold-over.
 *   Earth dam: depth is the lined depth (no extra freeboard); walls measured along the slope;
 *   perimeter taken half way up the slope.
 * - Liner to order: 3.0 m rolls, 2.7 m effective after overlaps. Floor strips cut to the floor
 *   length (cheaper direction); wall ring = perimeter + 5% waste, one ring per strip of wall;
 *   a narrow leftover top strip (leftover + 0.15 m lap <= 1.35 m) is cut several pieces across one roll.
 * - Digging the anchor trench is earthworks and is quoted per job.
 */

export const LINER_AREA_RULES = {
  rollWidthM: 3.0,
  overlapFactor: 0.9,
  ringWaste: 0.05,
  wallOverhangM: 0.3,
  /** Earth dams: liner runs this far into an anchor trench around the top (owner, 4 Dec 2026). */
  earthAnchorTrenchM: 1.0,
  partialStrip: { lapM: 0.15, maxWidthM: 1.35 },
} as const;

export type DamShape =
  | { shape: "earth"; topLength: number; topWidth: number; depth: number; sideSlope: number }
  | { shape: "round"; diameter: number; height: number }
  | { shape: "rectangular"; length: number; width: number; height: number };

export type LinerArea = {
  floorLength: number;
  floorWidth: number;
  /** Wall length: along the slope for an earth dam, else the wall height. */
  wallLength: number;
  perimeter: number;
  floorArea: number;
  wallArea: number;
  /** Floor + walls incl. the 0.3 m fold-over: what per-m² rates apply to. */
  surfaceArea: number;
  /** Liner bought, incl. overlaps and roll waste. */
  orderArea: number;
};

export class LinerAreaError extends Error {}

const ceil = (x: number) => Math.ceil(x - 1e-9);

/** Cheaper of running floor strips along the length or the width: [strips, m² bought]. */
function floorStrips(length: number, width: number, w: number, eff: number): number {
  const a = ceil(width / eff) * length * w;
  const b = ceil(length / eff) * width * w;
  return Math.min(a, b);
}

export function linerArea(dam: DamShape): LinerArea {
  const { rollWidthM: w, overlapFactor, ringWaste, wallOverhangM, earthAnchorTrenchM, partialStrip } = LINER_AREA_RULES;
  const over = dam.shape === "earth" ? earthAnchorTrenchM : wallOverhangM;
  const eff = w * overlapFactor;
  let floorLength: number, floorWidth: number, floorArea: number, floorBought: number, perimeter: number, wallLength: number;

  if (dam.shape === "earth") {
    const { topLength, topWidth, depth, sideSlope: s } = dam;
    if (!(topLength > 0 && topWidth > 0 && depth > 0 && s >= 0)) throw new LinerAreaError("Enter the top length, top width, depth and side slope.");
    floorLength = topLength - 2 * s * depth;
    floorWidth = topWidth - 2 * s * depth;
    if (floorLength < 1 || floorWidth < 1) throw new LinerAreaError("The floor would be smaller than 1 m: check the top size, depth and side slope.");
    floorArea = floorLength * floorWidth;
    floorBought = floorStrips(floorLength, floorWidth, w, eff);
    wallLength = depth * Math.sqrt(1 + s * s);
    perimeter = 2 * (floorLength + s * depth + (floorWidth + s * depth));
  } else if (dam.shape === "round") {
    const { diameter: d, height: h } = dam;
    if (!(d > 0 && h > 0)) throw new LinerAreaError("Enter the diameter and wall height.");
    floorLength = floorWidth = d;
    floorArea = Math.PI * (d / 2) ** 2;
    floorBought = ceil(d / eff) * d * w;
    wallLength = h;
    perimeter = Math.PI * d;
  } else {
    const { length: l, width: wd, height: h } = dam;
    if (!(l > 0 && wd > 0 && h > 0)) throw new LinerAreaError("Enter the length, width and wall height.");
    floorLength = l;
    floorWidth = wd;
    floorArea = l * wd;
    floorBought = floorStrips(l, wd, w, eff);
    wallLength = h;
    perimeter = 2 * (l + wd);
  }

  const need = wallLength + over;
  const ringLength = perimeter * (1 + ringWaste);
  let ringBought = ringLength * w * ceil(need / eff);
  const full = Math.floor(need / eff + 1e-9);
  const piece = need - full * eff + partialStrip.lapM;
  if (full >= 1 && need > full * eff + 1e-9 && piece <= partialStrip.maxWidthM) {
    const pieces = Math.floor(w / piece);
    ringBought = ringLength * w * full + (ringLength / pieces) * w;
  }
  const wallArea = perimeter * need;
  return {
    floorLength,
    floorWidth,
    wallLength,
    perimeter,
    floorArea,
    wallArea,
    surfaceArea: floorArea + wallArea,
    orderArea: floorBought + ringBought,
  };
}
