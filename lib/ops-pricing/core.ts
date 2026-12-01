/**
 * Shared arithmetic for the operations pricing engines (TypeScript port of the
 * Python calculators in the private operations repository, `pricing/`).
 *
 * Parity rules, so results match Python's `decimal` module to the cent:
 *  - Every value is a decimal.js Decimal at 60 significant digits with
 *    round-half-even, the same context as `getcontext().prec = 60`.
 *  - Expressions keep Python's evaluation order: each operation rounds, so
 *    `a * b / c` is not the same as `a * (b / c)` at the last digit.
 *  - Money is quantized half-up to cents, like `money()` in hdpe_pricing.py.
 *
 * No rates, costs or margins live in this file or anywhere in this public
 * repository: they come from the parameter versions stored in Supabase.
 */
import DecimalBase from "decimal.js";

export const Dec = DecimalBase.clone({
  precision: 60,
  rounding: DecimalBase.ROUND_HALF_EVEN,
  toExpNeg: -100,
  toExpPos: 100,
});
export type Dec = InstanceType<typeof Dec>;
/** decimal.js rounding modes (named explicitly: decimal.js calls Python's ROUND_CEILING "ROUND_CEIL"). */
export const R = { UP: 0, DOWN: 1, CEILING: 2, FLOOR: 3, HALF_UP: 4, HALF_EVEN: 6 } as const;
export type DecLike = Dec | string | number;

export const ZERO = new Dec(0);
export const ONE = new Dec(1);
/** Same digits as `PI` in torch_on_pricing.py. */
export const PI = new Dec("3.14159265358979323846264338327950288");

export class InputError extends Error {
  override name = "InputError";
}
export class OutputError extends Error {
  override name = "OutputError";
}

/** `D(str(v))`: Python builds a Decimal from the JSON value's text. */
export function D(v: unknown): Dec {
  if (v instanceof Dec) return v;
  if (typeof v === "boolean" || v === null || v === undefined) throw new InputError(`not a number: ${String(v)}`);
  const s = typeof v === "number" ? pyFloatText(v) : String(v).trim();
  try {
    const d = new Dec(s);
    if (!d.isFinite()) throw new Error("not finite");
    return d;
  } catch {
    throw new InputError(`not a number: ${s}`);
  }
}

/** Python `str(float)` for the values JSON carries (repr is the shortest round-trip text, as in JS). */
function pyFloatText(n: number): string {
  if (Number.isInteger(n)) return String(n);
  return String(n);
}

export function roundHalfUp(x: Dec, places = 2): Dec {
  return x.toDecimalPlaces(places, R.HALF_UP);
}
/** Python ROUND_UP: away from zero. */
export function roundUp(x: Dec, places = 0): Dec {
  return x.toDecimalPlaces(places, R.UP);
}
export function ceilInt(x: Dec): number {
  return x.toDecimalPlaces(0, R.CEILING).toNumber();
}
export function money(x: Dec): Dec {
  return roundHalfUp(x, 2);
}
/** Python `int(a // b)` for non-negative operands. */
export function floorDiv(a: Dec, b: Dec): number {
  return a.div(b).toDecimalPlaces(0, R.DOWN).toNumber();
}
export function max(a: Dec, b: Dec): Dec {
  return a.gte(b) ? a : b;
}
export function sum(xs: Dec[]): Dec {
  return xs.reduce((acc, x) => acc.plus(x), ZERO);
}

/**
 * `_s()` in hdpe_pricing.py: plain text, at most 6 decimals. decimal.js does
 * not keep trailing zeros, so `3780.00` prints as `3780`; parity tests compare
 * numbers by value, and money fields use `moneyText`.
 */
export function s(v: Dec): string {
  const dp = v.decimalPlaces();
  return dp <= 6 ? v.toFixed() : roundHalfUp(v, 6).toFixed();
}
/** A money value as Python prints it after `money()`: always two decimals. */
export function moneyText(v: Dec): string {
  return v.toFixed(2);
}
/** `_num()` in hdpe_pricing.py: `format(x.normalize(), "f")`. */
export function num(v: Dec): string {
  return v.toFixed();
}
/** Python f-string `{x:.2f}` on a Decimal (half-even, like the format spec). */
export function f2(v: Dec, places = 2): string {
  return v.toFixed(places, R.HALF_EVEN);
}
/** Python `f"{x*100:.0f}"`. */
export function f0(v: Dec): string {
  return v.toFixed(0, R.HALF_EVEN);
}

/** Parameters common to the HDPE family (HDPE, torch-on, PVC): `Params` in hdpe_pricing.py. */
export type FamilyParams = {
  raw: Record<string, unknown> & RawFamily;
  version: string;
  com: Record<string, Dec>;
  scale: [Dec, Dec][];
  waste: [Dec, Dec][];
  site: Record<string, Dec>;
  tr: Record<string, Dec | boolean>;
  share: Record<string, Dec>;
};

type RawFamily = {
  version: string;
  gp_scale: { anchors: { price: DecLike; gp: DecLike }[] };
  waste: { anchors: { area: DecLike; waste: DecLike }[]; status?: string };
  commercial: Record<string, DecLike>;
  site: Record<string, unknown>;
  transport: Record<string, unknown>;
  split: { material_share: Record<string, DecLike>; status: string };
  quote_format: Record<string, unknown>;
  scope_limits: Record<string, DecLike>;
};

function sortPairs(pairs: [Dec, Dec][]): [Dec, Dec][] {
  return pairs.sort((a, b) => a[0].comparedTo(b[0]) || a[1].comparedTo(b[1]));
}

/** `load_parameters()` of hdpe/torch-on/pvc: same shape; HDPE keeps booleans in `transport`. */
export function familyParams(raw: RawFamily, keepBooleans = false): FamilyParams {
  const skip = new Set(["status", "note"]);
  const pick = (o: Record<string, unknown>, bools: boolean) =>
    Object.fromEntries(
      Object.entries(o)
        .filter(([k]) => !skip.has(k))
        .map(([k, v]) => [k, bools && typeof v === "boolean" ? v : D(v)]),
    );
  return {
    raw: raw as FamilyParams["raw"],
    version: raw.version,
    com: Object.fromEntries(Object.entries(raw.commercial).map(([k, v]) => [k, D(v)])),
    scale: sortPairs(raw.gp_scale.anchors.map((a) => [D(a.price), D(a.gp)] as [Dec, Dec])),
    waste: sortPairs(raw.waste.anchors.map((a) => [D(a.area), D(a.waste)] as [Dec, Dec])),
    site: pick(raw.site, false) as Record<string, Dec>,
    tr: pick(raw.transport, keepBooleans) as Record<string, Dec | boolean>,
    share: Object.fromEntries(Object.entries(raw.split.material_share).map(([k, v]) => [k, D(v)])),
  };
}

export function trDec(p: FamilyParams, key: string): Dec {
  const v = p.tr[key];
  if (!(v instanceof Dec)) throw new OutputError(`transport.${key} is not a number`);
  return v;
}

/** Log-linear interpolation, flat outside the anchors (`interp_log`). */
export function interpLog(x: Dec, pts: [Dec, Dec][]): Dec {
  if (x.lte(pts[0][0])) return pts[0][1];
  if (x.gte(pts[pts.length - 1][0])) return pts[pts.length - 1][1];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[i + 1];
    if (x1.lte(x) && x.lte(x2)) {
      // y1 + (y2 - y1) * ln(x / x1) / ln(x2 / x1), left to right as Python evaluates it
      return y1.plus(y2.minus(y1).times(x.div(x1).ln()).div(x2.div(x1).ln()));
    }
  }
  throw new OutputError("interpolation fell through");
}

export function targetGp(price: Dec, p: FamilyParams): Dec {
  return interpLog(price, p.scale);
}

/** Package price P with P * (1 - GP(P)) = cost, by 120 bisection steps (`solve_package_price`). */
export function solvePackagePrice(cost: Dec, p: FamilyParams): Dec {
  const gps = p.scale.map(([, g]) => g);
  const minGp = gps.reduce((a, b) => (b.lt(a) ? b : a));
  const maxGp = gps.reduce((a, b) => (b.gt(a) ? b : a));
  let lo = cost.div(ONE.minus(minGp));
  let hi = cost.div(ONE.minus(maxGp));
  for (let i = 0; i < 120; i++) {
    const mid = lo.plus(hi).div(2);
    if (mid.times(ONE.minus(targetGp(mid, p))).lt(cost)) lo = mid;
    else hi = mid;
  }
  return lo.plus(hi).div(2);
}

/** Calendar maths for quote and rate expiry (`date + timedelta(days=n)`). */
export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export type Severity = "info" | "warn" | "block";
export type EngineException = { code: string; severity: Severity; message: string };

export type XeroLine = {
  item_code: string;
  description: string;
  quantity: string;
  unit_price: string;
  line_amount: string;
};

/** A priced line before it is written out (`{"code", "description", "quantity", "unit", "amount"}`). */
export type Line = { code: string; description: string; quantity: Dec; unit: Dec; amount: Dec };

export function xeroLines(lines: Line[]): XeroLine[] {
  return lines.map((l) => ({
    item_code: l.code,
    description: l.description,
    quantity: s(l.quantity),
    unit_price: s(l.unit),
    line_amount: s(l.amount),
  }));
}

/** Python's `list.sort(key=lambda l: l["code"] != "005")`: stable, site establishment first. */
export function siteEstablishmentFirst(lines: Line[]): Line[] {
  return [...lines.filter((l) => l.code === "005"), ...lines.filter((l) => l.code !== "005")];
}

/** Drop keys whose value is null/undefined: "a null field counts as not given". */
export function dropNulls(raw: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(raw).filter(([, v]) => v !== null && v !== undefined));
}

export function rejectUnknown(raw: Record<string, unknown>, allowed: ReadonlySet<string>): void {
  const unknown = Object.keys(raw).filter((k) => !allowed.has(k)).sort();
  if (unknown.length) throw new InputError(`unknown input field(s): ${unknown.join(", ")}`);
}

/** Python truthiness for `bool(raw.get(k, False))`. */
export function truthy(v: unknown): boolean {
  if (v === null || v === undefined || v === false || v === 0 || v === "") return false;
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === "object") return Object.keys(v as object).length > 0;
  return true;
}

/** Python `str(x)` of a Decimal built from parameter text, used inside messages. */
export function pyStr(v: Dec): string {
  return v.toFixed();
}

/** Lines must add up and VAT must reconcile (`validate_output` in the family engines). */
export function checkTotals(lines: XeroLine[], totals: { total_excl_vat: string; vat: string; total_incl_vat: string }): void {
  const total = sum(lines.map((l) => D(l.line_amount)));
  if (!total.eq(D(totals.total_excl_vat))) throw new OutputError("Xero lines do not sum to the subtotal");
  if (!D(totals.total_incl_vat).eq(D(totals.total_excl_vat).plus(D(totals.vat)))) throw new OutputError("VAT does not add up");
}
