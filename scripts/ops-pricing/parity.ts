/**
 * Parity check: TypeScript pricing engines against the Python calculators.
 *
 *   node --experimental-strip-types scripts/ops-pricing/parity.ts \
 *     --ops /path/to/damtech-ai-operations [--vectors /path/to/docs/test-vectors] \
 *     [--engine pvc] [--random 2000] [--seed 1] [--report out.md]
 *
 * Needs local checkouts of the private operations repository (calculators and
 * parameter files) and, optionally, its test vectors. Nothing private is
 * written into this repository: cases, results and the report go to a temp
 * folder unless --report names a file.
 *
 * Comparison: every field of the Python result must equal the TypeScript
 * result. Numbers compare by value (decimal.js drops trailing zeros), text
 * compares exactly after normalising the numbers inside it. Inputs Python
 * refuses must also be refused by TypeScript.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Dec } from "../../lib/ops-pricing/core.ts";
import { ENGINES, type EngineName } from "../../lib/ops-pricing/index.ts";
import type { StockLedger, StockLedgers } from "../../lib/ops-pricing/hdpe.ts";

type Case = { id: string; engine: EngineName; version: string; as_of: string; input: Record<string, unknown> };

const args = process.argv.slice(2);
const arg = (name: string, dflt?: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : dflt;
};
const ops = arg("ops");
if (!ops) throw new Error("--ops is required");
const vectors = arg("vectors");
const only = arg("engine") as EngineName | undefined;
const randomN = Number(arg("random", "1000"));
let seed = Number(arg("seed", "1"));

const VECTOR_ENGINES: Record<string, EngineName | undefined> = {
  "damtech-pvc-pricing": "pvc",
  "damtech-torch-on-pricing": "torch_on",
  "damtech-hdpe-pricing-DRAFT": "hdpe",
  ringbeam: "ringbeam",
  "damtech-reservoir-pricing": "reservoir",
};
const LATEST: Record<EngineName, string> = { pvc: "pvc-2026-11-13-r7", torch_on: "torch-on-2026-11-24-r8", hdpe: "hdpe-2026-11-24-draft8", ringbeam: "ringbeam-2026-11-19-r1", reservoir: "reservoir-2026-11-12-r15" };

/** Small deterministic generator (mulberry32) so a failing case can be replayed. */
function rnd(): number {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = <T,>(xs: T[]): T => xs[Math.floor(rnd() * xs.length)];
const between = (lo: number, hi: number, dp = 1) => Number((lo + rnd() * (hi - lo)).toFixed(dp));

const GENERATORS: Record<EngineName, () => Record<string, unknown>> = {
  pvc: () => {
    const shape = pick(["round", "rect", "earth"]);
    const input: Record<string, unknown> = {
      gsm: pick([550, 850]),
      installed: rnd() < 0.3,
      one_way_km: pick([0, between(5, 300, 0), between(300, 900, 0)]),
      region: pick(["pretoria", "cape"]),
    };
    if (shape === "round") Object.assign(input, { dam_diameter_m: between(1, 40), dam_height_m: between(0.3, 4, 2) });
    if (shape === "rect") Object.assign(input, { dam_length_m: between(2, 80), dam_width_m: between(2, 60), dam_height_m: between(0.3, 4, 2) });
    if (shape === "earth") Object.assign(input, { dam_top_length_m: between(8, 120), dam_top_width_m: between(8, 90), dam_depth_m: between(1, 6, 2), side_slope: pick([0, 0.5, 1, 1.5, 2]) });
    if (rnd() < 0.15) input.truck_km_one_way = between(10, 600, 0);
    if (input.installed && rnd() < 0.3) input.productivity_m2_day = pick([150, 300, 500]);
    return input;
  },
  torch_on: () => {
    const shape = pick(["area", "round", "rect"]);
    const input: Record<string, unknown> = {
      thickness_mm: pick([3, 3, 3, 4]),
      installed: rnd() < 0.6,
      one_way_km: pick([0, between(5, 300, 0), between(300, 900, 0)]),
      region: pick(["pretoria", "cape"]),
    };
    if (shape === "area") input.net_area_m2 = pick([between(5, 80, 1), between(80, 800, 0), between(800, 6000, 0)]);
    if (shape === "round") Object.assign(input, { dam_diameter_m: between(2, 30), dam_height_m: between(0.5, 4, 2) });
    if (shape === "rect") Object.assign(input, { dam_length_m: between(2, 40), dam_width_m: between(2, 30), dam_height_m: between(0.3, 3, 2) });
    if (shape !== "area" && rnd() < 0.3) input.wall_top_m = pick([0, 0.2, 0.3, 0.45]);
    if (rnd() < 0.1) input.coating = false;
    else if (rnd() < 0.15) input.coating_litres = between(1, 400, 0);
    if (rnd() < 0.1) input.truck_km_one_way = between(10, 600, 0);
    return input;
  },
  hdpe: () => {
    const byRoll = rnd() < 0.1;
    const input: Record<string, unknown> = {
      region: pick(["pretoria", "cape"]),
      thickness_mm: pick([0.5, 1, 1.0, 1.5, 2]),
      one_way_km: pick([0, between(5, 300, 0), between(300, 1200, 0)]),
    };
    if (byRoll) input.rolls = pick([1, 2, 3, 6]);
    else {
      input.net_area_m2 = pick([between(20, 400, 0), between(400, 3000, 0), between(3000, 40000, 0)]);
      const mode = pick(["supply", "installed", "installed", "fab"]);
      if (mode === "installed") input.installed = true;
      if (mode === "fab") input.fabrication = true;
      if (mode !== "supply" && rnd() < 0.3) input.established = true;
      if (rnd() < 0.3) {
        input.earth_dam = true;
        input.perimeter_m = between(30, 900, 0);
      }
      if (rnd() < 0.2) input.geotextile = { area_m2: input.net_area_m2, grade: pick(["A5", "A6"]) };
      if (rnd() < 0.1) input.use_stock = false;
      if (rnd() < 0.05) input.material_rate_override = { value: between(40, 160, 2), source: "test quote" };
    }
    if (rnd() < 0.2) input.delivery_km_one_way = between(10, 900, 0);
    if (rnd() < 0.1) input.mine_site = true;
    return input;
  },
  ringbeam: () => {
    const input: Record<string, unknown> = { tank_diameter_m: pick([3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, between(3, 20, 2)]) };
    if (rnd() < 0.6) input.one_way_km = pick([0, between(5, 600, 0)]);
    if (rnd() < 0.3) input.anchors = pick([4, 6, 8, 12, 16]);
    if (rnd() < 0.2) input.gp = pick([0.35, 0.4, 0.5]);
    if (rnd() < 0.5) input.rows = pick([1, 2, 3, 4, "4"]);
    return input;
  },
  reservoir: () => {
    const input: Record<string, unknown> = {
      diameter_m: pick([3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, between(3, 17, 1)]),
      rows: pick([1, 2, 3, 3, 4]),
      roof: rnd() < 0.5,
      installed: rnd() < 0.6,
      one_way_km: pick([0, between(5, 150, 0), between(150, 600, 0), between(600, 1300, 0)]),
    };
    if (rnd() < 0.15) input.coating = "aluzinc";
    if (rnd() < 0.15) input.liner = "hdpe";
    if (rnd() < 0.2) input.liner_gsm = 800;
    if (input.roof && rnd() < 0.2) input.roof_grade = "high";
    if (rnd() < 0.1) input.discount_pct = pick([2.5, 5, 10]);
    if (rnd() < 0.1) input.tolls_per_trip = pick([65, 120]);
    if (rnd() < 0.1) Object.assign(input, { extra1_description: "Extra valve", extra1_cost: between(200, 3000, 2) });
    if (rnd() < 0.05) input.crew_override = pick([2, 3, 4]);
    if (rnd() < 0.05) input.days_override = pick([1, 2.5, 4]);
    if (rnd() < 0.05) input.nights_override = pick([0, 2]);
    if (rnd() < 0.03) input.needs_crane = "yes";
    if (rnd() < 0.03) input.category = "hdpe";
    if (rnd() < 0.2) input.site = "Test farm";
    return input;
  },
};

function paramFiles(): Map<string, unknown> {
  const dir = path.join(ops!, "pricing", "parameters");
  const out = new Map<string, unknown>();
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".json"))) {
    try {
      const raw = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
      if (raw.version) out.set(raw.version, raw);
    } catch {
      /* not a parameter file */
    }
  }
  return out;
}

function buildCases(): Case[] {
  const cases: Case[] = [];
  if (vectors) {
    for (const f of fs.readdirSync(vectors).filter((x) => /^case-\d+\.json$/.test(x)).sort()) {
      const d = JSON.parse(fs.readFileSync(path.join(vectors, f), "utf8"));
      const engine = VECTOR_ENGINES[d.engine];
      const version = d.result?.parameter_version;
      if (!engine || (only && engine !== only) || !version) continue;
      // overlay versions ("r15+hdpe-liner-...") are the base version with the overlay the input selects
      const base = engine === "reservoir" ? String(version).split("+")[0] : String(version);
      if (base.includes("+")) continue;
      cases.push({ id: f.replace(".json", ""), engine, version: base, as_of: d.result.as_of ?? "2026-12-01", input: d.input });
    }
  }
  for (const engine of Object.keys(GENERATORS) as EngineName[]) {
    if (only && engine !== only) continue;
    for (let i = 0; i < randomN; i++) cases.push({ id: `${engine}-random-${i}`, engine, version: LATEST[engine], as_of: "2026-12-01", input: GENERATORS[engine]() });
  }
  return cases;
}

const NUM = /^-?\d+(\.\d+)?$/;
const NUM_IN_TEXT = /-?\d+(?:\.\d+)?/g;
const normText = (t: string) => t.replace(NUM_IN_TEXT, (m) => new Dec(m).toFixed());

function diff(a: unknown, b: unknown, at: string, out: string[]): void {
  if (out.length > 20) return;
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") {
    if (typeof a === "string" && typeof b === "string") {
      if (NUM.test(a) && NUM.test(b)) {
        if (!new Dec(a).eq(new Dec(b))) out.push(`${at}: ${a} != ${b}`);
      } else if (normText(a) !== normText(b)) out.push(`${at}: "${a.slice(0, 90)}" != "${b.slice(0, 90)}"`);
      return;
    }
    if (a !== b) out.push(`${at}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`);
    return;
  }
  if (Array.isArray(a) !== Array.isArray(b)) return void out.push(`${at}: array vs object`);
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) out.push(`${at}: ${a.length} items != ${b.length} items`);
    a.forEach((x, i) => diff(x, b[i], `${at}[${i}]`, out));
    return;
  }
  const ao = a as Record<string, unknown>;
  const bo = b as Record<string, unknown>;
  for (const k of new Set([...Object.keys(ao), ...Object.keys(bo)])) {
    if (!(k in ao)) out.push(`${at}.${k}: only in TypeScript`);
    else if (!(k in bo)) out.push(`${at}.${k}: missing in TypeScript`);
    else diff(ao[k], bo[k], `${at}.${k}`, out);
  }
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ops-parity-"));
const cases = buildCases();
fs.writeFileSync(path.join(tmp, "cases.json"), JSON.stringify(cases));
execFileSync("python3", ["-I", path.join(import.meta.dirname, "python_reference.py"), ops, path.join(tmp, "cases.json"), path.join(tmp, "python.json")], {
  stdio: "inherit",
});
const python = new Map((JSON.parse(fs.readFileSync(path.join(tmp, "python.json"), "utf8")) as { id: string; ok: boolean; result?: unknown; error?: string; message?: string }[]).map((r) => [r.id, r]));
const params = paramFiles();
/** Reservoir overlays (Aluzinc walls, HDPE liner), as reservoir_pricing.py loads them by default. */
const overlayFile = (name: string) => JSON.parse(fs.readFileSync(path.join(ops!, "pricing", "parameters", name), "utf8"));
const overlays = { aluzinc: overlayFile("aluzinc_2026-11-06_draft1.json"), hdpe_liner: overlayFile("reservoir_hdpe_liner_2026-11-06.json") };
/** Own-stock ledgers named by HDPE parameter files, read from the operations checkout like hdpe_stock.load(). */
const stockLedgers: StockLedgers = {};
for (const raw of params.values()) {
  for (const lot of Object.values(((raw as { stock_lots?: Record<string, { ledger: string }> }).stock_lots ?? {}))) {
    const file = path.join(ops!, lot.ledger);
    if (fs.existsSync(file)) stockLedgers[lot.ledger] = JSON.parse(fs.readFileSync(file, "utf8")) as StockLedger;
  }
}
const loaded = new Map<string, unknown>();

const rows: { id: string; engine: string; outcome: string; detail: string }[] = [];
for (const c of cases) {
  const py = python.get(c.id)!;
  const engine = ENGINES[c.engine];
  const key = `${c.engine}:${c.version}`;
  if (!loaded.has(key)) loaded.set(key, engine.load(params.get(c.version)));
  let ts: unknown;
  let tsError: string | null = null;
  try {
    ts = engine.price(structuredClone(c.input), loaded.get(key), c.as_of, { stock: stockLedgers, overlays });
  } catch (e) {
    tsError = `${(e as Error).name}: ${(e as Error).message}`;
  }
  if (!py.ok) {
    rows.push({ id: c.id, engine: c.engine, outcome: tsError ? "match (both refuse)" : "MISMATCH", detail: tsError ? "" : `Python refused: ${py.error}: ${py.message}` });
    continue;
  }
  if (tsError) {
    rows.push({ id: c.id, engine: c.engine, outcome: "MISMATCH", detail: `TypeScript refused: ${tsError}` });
    continue;
  }
  const d: string[] = [];
  diff(py.result, ts, "", d);
  rows.push({ id: c.id, engine: c.engine, outcome: d.length ? "MISMATCH" : "match", detail: d.join(" | ") });
}

const bad = rows.filter((r) => r.outcome === "MISMATCH");
const byEngine = new Map<string, { n: number; bad: number }>();
for (const r of rows) {
  const e = byEngine.get(r.engine) ?? { n: 0, bad: 0 };
  e.n++;
  if (r.outcome === "MISMATCH") e.bad++;
  byEngine.set(r.engine, e);
}
const report = [
  `# Pricing parity report`,
  ``,
  `Cases: ${rows.length} (${rows.filter((r) => !r.id.includes("random")).length} recorded quotes, ${rows.filter((r) => r.id.includes("random")).length} generated, seed ${arg("seed", "1")}).`,
  ``,
  `| Engine | Cases | Mismatches |`,
  `|---|---|---|`,
  ...[...byEngine].map(([e, v]) => `| ${e} | ${v.n} | ${v.bad} |`),
  ``,
  ...(bad.length ? ["## Mismatches", "", ...bad.slice(0, 50).map((r) => `- ${r.id}: ${r.detail}`)] : ["All results match field for field."]),
].join("\n");
const reportPath = arg("report") ?? path.join(tmp, "parity-report.md");
fs.writeFileSync(reportPath, report + "\n");
console.log(report);
console.log(`\nReport: ${reportPath}`);
process.exit(bad.length ? 1 : 0);
