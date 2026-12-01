/**
 * Python float semantics the engineering checks depend on (wall design, roof
 * structure). JavaScript numbers are the same IEEE doubles, but a few Python
 * built-ins behave differently from their JS look-alikes:
 *  - `round(x, n)` rounds the EXACT binary value half-even (round(2.675, 2) == 2.67);
 *  - `round(x)` returns an int, half-even (round(0.5) == 0);
 *  - `sum()` of floats uses Neumaier compensated summation (Python 3.12+);
 *  - `math.hypot` is (nearly) correctly rounded.
 */
import DecimalBase from "decimal.js";

const Big = DecimalBase.clone({ precision: 1200, rounding: DecimalBase.ROUND_HALF_EVEN, toExpNeg: -2000, toExpPos: 2000 });
type Big = InstanceType<typeof Big>;
const HALF_EVEN = 6;

/** The exact decimal value of a double. */
export function exactDec(x: number): Big {
  if (!Number.isFinite(x)) throw new Error(`not finite: ${x}`);
  if (x === 0) return new Big(0);
  // BigInt() calls rather than literals: the project targets ES2017.
  const B = BigInt;
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, x);
  const bits = view.getBigUint64(0);
  const negative = bits >> B(63) === B(1);
  const expBits = (bits >> B(52)) & B(0x7ff);
  const frac = bits & ((B(1) << B(52)) - B(1));
  const mant = expBits ? frac | (B(1) << B(52)) : frac;
  const e = (expBits ? expBits : B(1)) - B(1075);
  let text: string;
  if (e >= B(0)) {
    text = (mant << e).toString();
  } else {
    const k = -e;
    const digits = (mant * B(5) ** k).toString().padStart(Number(k) + 1, "0");
    text = `${digits.slice(0, digits.length - Number(k))}.${digits.slice(digits.length - Number(k))}`;
  }
  return new Big(negative ? `-${text}` : text);
}

/**
 * Python `round(x, n)` for a float and n >= 1. Number#toFixed already rounds the exact binary value;
 * it only differs from Python on an exact tie (Python: half-even, toFixed: half-up), so ties, which
 * are rare, are settled on the exact decimal value.
 */
export function pyRound(x: number, n: number): number {
  const scaled = Math.abs(x) * 10 ** n;
  const frac = scaled - Math.floor(scaled);
  if (Math.abs(frac - 0.5) > 1e-6) return Number(x.toFixed(n));
  return Number(exactDec(x).toDecimalPlaces(n, HALF_EVEN).toString());
}

/** Python `round(x)` (no ndigits): an integer, half-even. `x % 1` is exact for doubles. */
export function pyRoundInt(x: number): number {
  if (Math.abs(x % 1) === 0.5) return 2 * Math.round(x / 2);
  return Math.round(x);
}

/** Python `sum()` over floats: Neumaier summation as in CPython 3.12+. */
export function pySum(xs: Iterable<number>): number {
  let f = 0;
  let c = 0;
  for (const x of xs) {
    const t = f + x;
    if (Math.abs(f) >= Math.abs(x)) c += f - t + x;
    else c += x - t + f;
    f = t;
  }
  if (c && Number.isFinite(c)) f += c;
  return f;
}

/** Dekker split for error-free products (no FMA in JavaScript). */
function twoProduct(a: number, b: number): [number, number] {
  const p = a * b;
  const SPLIT = 134217729; // 2^27 + 1
  const ca = SPLIT * a;
  const ah = ca - (ca - a);
  const al = a - ah;
  const cb = SPLIT * b;
  const bh = cb - (cb - b);
  const bl = b - bh;
  return [p, ah * bh - p + ah * bl + al * bh + al * bl];
}
function twoSum(a: number, b: number): [number, number] {
  const s = a + b;
  const bb = s - a;
  return [s, a - (s - bb) + (b - bb)];
}

/**
 * Python `math.hypot(x, y)`: sqrt(x*x + y*y) with the sum of squares carried in double-double and
 * one Newton correction, which gives the correctly rounded result, as CPython's hypot does.
 */
export function pyHypot(x: number, y: number): number {
  x = Math.abs(x);
  y = Math.abs(y);
  if (x === 0) return y;
  if (y === 0) return x;
  const [x2, ex] = twoProduct(x, x);
  const [y2, ey] = twoProduct(y, y);
  const [hi, e1] = twoSum(x2, y2);
  const lo = e1 + ex + ey;
  const s = Math.sqrt(hi + lo);
  const [ss, es] = twoProduct(s, s);
  return s + (hi - ss - es + lo) / (2 * s);
}

/** Python `max(values, key=abs)`: the first value with the largest magnitude. */
export function maxByAbs(...xs: number[]): number {
  let best = xs[0];
  for (const x of xs.slice(1)) if (Math.abs(x) > Math.abs(best)) best = x;
  return best;
}

/** Python `repr(float)` as text that Decimal accepts (shortest round-trip digits, like JS). */
export function reprFloat(x: number): string {
  return String(x);
}

/** Python `math.radians` / `math.degrees` (CPython multiplies by a precomputed factor). */
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
export const radians = (x: number) => x * DEG_TO_RAD;
export const degrees = (x: number) => x * RAD_TO_DEG;

/** Python `f"{x:.Nf}"` on a float: half-even on the exact binary value. */
export function fmtFixed(x: number, places: number): string {
  return pyRound(x, places).toFixed(places);
}

/**
 * math.tan / math.atan / math.cos for floats. CPython calls the C library (glibc), whose results are
 * correctly rounded in practically every case; V8's trig is not always, so these few calls are computed
 * at 30 digits and rounded to the nearest double. `x ** y` uses Math.pow: it runs millions of times in
 * the roof search, and the parity check shows no difference in any priced or reported value.
 */
const P = DecimalBase.clone({ precision: 30, rounding: DecimalBase.ROUND_HALF_EVEN, toExpNeg: -400, toExpPos: 400 });
const toP = (x: number) => new P(exactDec(x).toString());
const back = (v: InstanceType<typeof P>) => Number(v.toString());

export function pyPow(x: number, y: number): number {
  if (y === 2) return x * x;
  return Math.pow(x, y);
}
export const pyTan = (x: number) => back(P.tan(toP(x)));
export const pyAtan = (x: number) => back(P.atan(toP(x)));
export const pyCos = (x: number) => back(P.cos(toP(x)));
