/**
 * Reservoir calculator on the precomputed price grid (reservoir_price_grid,
 * filled by the operations session's Python calculator from the supplier
 * cost anchors). The panel shows a grid row's lines as stored and adds only
 * two things for installed jobs, both from pricing_rules:
 *  - a Transport line: one-way km x 2 x crew_travel_per_return_km;
 *  - at or beyond far_site_km, the Site Establishment unit price becomes
 *    round-to-R10(site_day_rate + 2 x site_day_rate / site_days).
 * No other pricing logic lives here.
 */

export type GridLine = { description: string; quantity: number; unit_price: number; line_amount: number };

export type GridRow = {
  diameter_m: number;
  rows: number;
  height_m: number;
  installed: boolean;
  roof: boolean;
  capacity_kl: number | null;
  site_days: number | null;
  crew: number | null;
  total_excl_vat: number;
  vat: number;
  total_incl_vat: number;
  gp_pct: number | null;
  lines: GridLine[];
  flags: unknown;
  anchors_version: string;
  computed_at: string;
};

export type CostAnchor = {
  key: string;
  label: string;
  supplier: string | null;
  unit: string;
  cost: number;
  quote_ref: string | null;
  quote_date: string | null;
  valid_days: number | null;
  status: string;
  note: string | null;
  updated_at: string;
};

export const ANCHOR_STATUSES = ["quoted", "invoiced", "placeholder", "estimate"] as const;

/** Wall heights by number of sheet rows. */
export const HEIGHTS: { rows: number; height_m: number }[] = [
  { rows: 2, height_m: 1.524 },
  { rows: 3, height_m: 2.286 },
  { rows: 4, height_m: 3.048 },
];

export const DIAMETERS: number[] = Array.from({ length: (17 - 1.5) / 0.5 + 1 }, (_, i) => 1.5 + i * 0.5);

export const VAT_RATE = 0.15;
export const FAR_SITE_DESCRIPTION = "Site Establishment (± 2 travel days included)";

export type CalcRules = { crew_travel_per_return_km: number; far_site_km: number; site_day_rate: number };

export type CalcInput = { diameter_m: number; rows: number; installed: boolean; roof: boolean; one_way_km: number };

const round2 = (n: number) => Math.round(n * 100) / 100;
const num = (v: unknown) => Number(v ?? 0);

export type CalcResult = {
  lines: GridLine[];
  total_excl_vat: number;
  vat: number;
  total_incl_vat: number;
  notes: string[];
  /** The stored lines do not add up to the stored total (shown as a warning). */
  grid_total_mismatch: boolean;
};

export function priceFromGrid(row: GridRow, input: CalcInput, rules: CalcRules): CalcResult {
  const lines: GridLine[] = (Array.isArray(row.lines) ? row.lines : []).map((l) => ({
    description: String(l.description ?? ""),
    quantity: num(l.quantity),
    unit_price: num(l.unit_price),
    line_amount: num(l.line_amount),
  }));
  const storedSum = round2(lines.reduce((s, l) => s + l.line_amount, 0));
  const notes: string[] = [];
  const km = row.installed && input.one_way_km > 0 ? input.one_way_km : 0;

  if (km > 0) {
    const returnKm = round2(km * 2);
    lines.push({
      description: "Transport",
      quantity: returnKm,
      unit_price: rules.crew_travel_per_return_km,
      line_amount: round2(returnKm * rules.crew_travel_per_return_km),
    });
    notes.push(`Transport: ${km} km one way × 2 × R${rules.crew_travel_per_return_km.toFixed(2)} per return km.`);
    const days = num(row.site_days);
    if (km >= rules.far_site_km) {
      const site = lines.find((l) => /^site establishment/i.test(l.description));
      if (site && days > 0) {
        site.unit_price = Math.round((rules.site_day_rate + (2 * rules.site_day_rate) / days) / 10) * 10;
        site.line_amount = round2(site.quantity * site.unit_price);
        site.description = FAR_SITE_DESCRIPTION;
        notes.push(`Far site (${rules.far_site_km} km or more): site establishment includes 2 travel days.`);
      } else {
        notes.push(`Far site (${rules.far_site_km} km or more), but this row has no Site Establishment line or site days: not adjusted.`);
      }
    }
  }
  if (row.installed && km === 0) notes.push("No distance given: priced at 0 km, transport not included.");
  const excl = round2(lines.reduce((s, l) => s + l.line_amount, 0));
  const vat = round2(excl * VAT_RATE);
  return {
    lines,
    total_excl_vat: excl,
    vat,
    total_incl_vat: round2(excl + vat),
    notes,
    grid_total_mismatch: Math.abs(storedSum - num(row.total_excl_vat)) > 0.05,
  };
}

/** Grid prices are out of date when an anchor changed after the oldest grid row was computed. */
export function gridIsStale(anchorUpdatedAts: string[], gridComputedAts: string[]): boolean {
  if (!anchorUpdatedAts.length || !gridComputedAts.length) return false;
  const newestAnchor = Math.max(...anchorUpdatedAts.map((t) => Date.parse(t)));
  const oldestGrid = Math.min(...gridComputedAts.map((t) => Date.parse(t)));
  return newestAnchor > oldestGrid;
}

/** When the supplier quote expires, if it has a date and a validity. */
export function anchorValidUntil(a: Pick<CostAnchor, "quote_date" | "valid_days">): string | null {
  if (!a.quote_date || !a.valid_days) return null;
  const d = new Date(`${a.quote_date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + a.valid_days);
  return d.toISOString().slice(0, 10);
}

/** Reads the calculator inputs from the page's query string; falls back to safe defaults. */
export function parseCalcInput(q: Record<string, string | string[] | undefined>): CalcInput | null {
  const one = (k: string) => (Array.isArray(q[k]) ? q[k]![0] : q[k]);
  if (one("d") === undefined) return null;
  const d = Number(one("d"));
  const rows = Number(one("rows"));
  const km = Number(String(one("km") ?? "").replace(",", "."));
  return {
    diameter_m: DIAMETERS.includes(d) ? d : DIAMETERS[0],
    rows: HEIGHTS.some((h) => h.rows === rows) ? rows : 3,
    installed: one("type") === "installed",
    roof: one("roof") === "yes",
    one_way_km: Number.isFinite(km) && km > 0 ? Math.min(km, 5000) : 0,
  };
}

export function flagList(flags: unknown): string[] {
  if (!flags) return [];
  if (Array.isArray(flags)) return flags.map((f) => (typeof f === "string" ? f : JSON.stringify(f)));
  if (typeof flags === "object") return Object.entries(flags as Record<string, unknown>).filter(([, v]) => v !== false && v !== null).map(([k, v]) => (v === true ? k : `${k}: ${typeof v === "string" ? v : JSON.stringify(v)}`));
  return [String(flags)];
}

/** Plain-language labels for the calculator's flag codes. */
const FLAG_LABELS: Record<string, string> = {
  EXPIRED_RATE: "A supplier quote has expired",
  UNVERIFIED_RATE: "Some costs are estimates",
  GP_BELOW_MIN: "Margin below target",
  SCALE_DRIFT: "Price off the usual scale",
};

/** "SOME_CODE" -> "Some code"; known codes get a plain label. */
export function flagLabel(flag: string): string {
  const code = flag.split(":")[0].trim();
  if (FLAG_LABELS[code]) return FLAG_LABELS[code];
  if (/^[A-Z0-9_]+$/.test(code)) return code.charAt(0) + code.slice(1).toLowerCase().replace(/_/g, " ");
  return flag;
}

/** Short display label for a supplier cost: drops the bracketed detail. */
export function shortCostLabel(label: string): string {
  const cut = label.indexOf(" (");
  return cut > 0 ? label.slice(0, cut) : label;
}

/** Supplier costs that are not yet a real quote or invoice (placeholder or estimate), for the warning badge. */
export function unconfirmedAnchors(anchors: Pick<CostAnchor, "label" | "status">[], anchorsVersion?: string | null): string[] {
  const fromTable = anchors.filter((a) => a.status === "placeholder" || a.status === "estimate").map((a) => `${a.label} (${a.status})`);
  if (fromTable.length) return fromTable;
  return anchorsVersion && /placeholder/i.test(anchorsVersion) ? ["Some supplier costs (see the cost version)"] : [];
}

/** Query-string prefix for "what if" cost overrides, e.g. o_wall_sheet_080=170. */
export const OVERRIDE_PREFIX = "o_";

/**
 * "What if" overrides from the query string: only keys of known costs whose
 * value differs from the current cost. Empty when nothing changed.
 */
export function parseOverrides(
  q: Record<string, string | string[] | undefined>,
  anchors: Pick<CostAnchor, "key" | "cost">[],
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const a of anchors) {
    const raw = q[`${OVERRIDE_PREFIX}${a.key}`];
    const text = String(Array.isArray(raw) ? raw[0] : raw ?? "").trim().replace(/\s/g, "").replace(",", ".");
    if (text === "") continue;
    const n = Number(text);
    if (!Number.isFinite(n) || n < 0) continue;
    if (Math.abs(n - Number(a.cost)) > 0.0001) out[a.key] = n;
  }
  return out;
}

/** reservoir_quote() result in the grid-row shape priceFromGrid reads. */
export function quoteAsGridRow(q: Record<string, unknown>, fallback: GridRow): GridRow {
  return {
    ...fallback,
    site_days: q.site_days === undefined ? fallback.site_days : (q.site_days as number | null),
    crew: q.crew === undefined ? fallback.crew : (q.crew as number | null),
    total_excl_vat: Number(q.total_excl_vat ?? 0),
    vat: Number(q.vat ?? 0),
    total_incl_vat: Number(q.total_incl_vat ?? 0),
    gp_pct: q.gp_pct === undefined || q.gp_pct === null ? null : Number(q.gp_pct),
    lines: Array.isArray(q.lines) ? (q.lines as GridLine[]) : [],
    flags: q.flags ?? null,
  };
}

/** Difference of the "what if" total against the stored price, in rand and percent. */
export function priceDifference(stored: number, whatIf: number): { rand: number; pct: number | null } {
  const rand = Math.round((whatIf - stored) * 100) / 100;
  return { rand, pct: stored ? Math.round(((whatIf - stored) / stored) * 1000) / 10 : null };
}
