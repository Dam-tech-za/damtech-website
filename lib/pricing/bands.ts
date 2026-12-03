/**
 * Price bands and pricing rules (tables pricing_bands, pricing_rules).
 * The panel only views and edits the values; the operations session reads
 * them and checks quotes (pricing/band_check.py). No pricing logic here, and
 * nothing is tied to a product: new products or scopes show up by themselves.
 */

export type PricingBand = {
  id: string;
  product: string;
  scope: string;
  unit: string;
  size_min: number;
  size_max: number | null;
  list_price: number;
  floor_price: number;
  site_days: number | null;
  thin_margin: boolean;
  flags: string | null;
  active: boolean;
  version: string;
  approved_by: string | null;
  approved_at: string | null;
  updated_at: string;
};

export type PricingRule = { key: string; value: number; unit: string | null; note: string | null; version: string; updated_at: string };

/** Rules the panel never edits, with the text shown instead. */
export const READ_ONLY_RULES: Record<string, string> = {
  auto_send_enabled: "Owner switches this on in the operations session",
};

export type BandGroup = { product: string; scopes: { scope: string; bands: PricingBand[] }[] };

/** Group by product, then scope; bands sorted by size_min. Order of first appearance is alphabetical. */
export function groupBands(bands: PricingBand[]): BandGroup[] {
  const products = new Map<string, Map<string, PricingBand[]>>();
  for (const b of [...bands].sort((a, z) => a.product.localeCompare(z.product) || a.scope.localeCompare(z.scope) || Number(a.size_min) - Number(z.size_min))) {
    const scopes = products.get(b.product) ?? new Map<string, PricingBand[]>();
    scopes.set(b.scope, [...(scopes.get(b.scope) ?? []), b]);
    products.set(b.product, scopes);
  }
  return [...products].map(([product, scopes]) => ({ product, scopes: [...scopes].map(([scope, list]) => ({ scope, bands: list })) }));
}

/** "torch_on" -> "Torch on"; "hdpe" -> "HDPE". */
export function labelFor(value: string): string {
  const upper = new Set(["hdpe", "pvc"]);
  return value
    .split(/[_\s]+/)
    .map((w, i) => (upper.has(w.toLowerCase()) ? w.toUpperCase() : i === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(" ");
}

export function sizeRange(b: Pick<PricingBand, "size_min" | "size_max" | "unit">): string {
  const unit = b.unit === "m2" ? "m²" : b.unit;
  return b.size_max === null ? `${Number(b.size_min)}+ ${unit}` : `${Number(b.size_min)}–${Number(b.size_max)} ${unit}`;
}

export type BandPatch = Pick<PricingBand, "list_price" | "floor_price" | "site_days" | "thin_margin" | "flags" | "active">;

function numberField(raw: FormDataEntryValue | null, label: string, { optional = false } = {}): number | null {
  const text = String(raw ?? "").trim().replace(/\s/g, "").replace(",", ".");
  if (text === "") {
    if (optional) return null;
    throw new Error(`${label} is required.`);
  }
  const n = Number(text);
  if (!Number.isFinite(n) || n < 0) throw new Error(`${label} must be a number of 0 or more.`);
  return n;
}

/** Reads the editable band fields from a form. Throws a readable message on bad input. */
export function parseBandForm(form: FormData): BandPatch {
  const list = numberField(form.get("list_price"), "List price")!;
  const floor = numberField(form.get("floor_price"), "Floor price")!;
  if (floor > list) throw new Error("The floor price cannot be above the list price.");
  const flags = String(form.get("flags") ?? "").trim();
  return {
    list_price: list,
    floor_price: floor,
    site_days: numberField(form.get("site_days"), "Site days", { optional: true }),
    thin_margin: form.get("thin_margin") === "on",
    flags: flags || null,
    active: form.get("active") === "on",
  };
}

export function parseRuleValue(raw: FormDataEntryValue | null): number {
  const text = String(raw ?? "").trim().replace(/\s/g, "").replace(",", ".");
  if (text === "") throw new Error("A value is required.");
  const n = Number(text);
  if (!Number.isFinite(n)) throw new Error("The value must be a number.");
  return n;
}

/** Only the fields that changed, as { field: [old, new] }. */
export function changedFields<T extends Record<string, unknown>>(before: T, after: Partial<T>): Record<string, [unknown, unknown]> {
  const out: Record<string, [unknown, unknown]> = {};
  for (const [k, v] of Object.entries(after)) {
    const old = before[k];
    const same = typeof v === "number" || typeof old === "number" ? Number(old) === Number(v) && (old === null) === (v === null) : old === v;
    if (!same) out[k] = [old ?? null, v ?? null];
  }
  return out;
}
