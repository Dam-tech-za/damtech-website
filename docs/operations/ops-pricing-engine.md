# Operations pricing engine (TypeScript port)

Part of the automated operations build (plan: `docs/operations/automated-operations-build-plan.md`, Phase 1).

`lib/ops-pricing/` is a line-for-line TypeScript port of the Python calculators in the private
operations repository (`Dam-tech-za/damtech-ai-operations`, `pricing/`). Same inputs, same output
JSON, same cents. It runs in the admin panel and in Supabase functions.

## No numbers in this repository
This repository is public. Rates, supplier costs, GP targets and test quotes are **not** committed:
- the engines take a parameter version as input; versions will live in the `pricing_parameter_versions` table (Phase 1, next step);
- the unit tests (`lib/ops-pricing/ops-pricing.test.ts`) use made-up parameters;
- parity with Python is checked against a local checkout of the private repository.

## Parity check
```
node --experimental-strip-types scripts/ops-pricing/parity.ts \
  --ops ../damtech-ai-operations --vectors ../damtech-ai-operations/docs/test-vectors --random 1000
```
The script runs every recorded test quote (with the parameter version named in its result) and a
seeded set of generated inputs through both the Python calculator and the TypeScript engine, and
compares every field. Numbers compare by value; inputs Python refuses must also be refused.

Results, 1 Dec 2026 (operations branch `claude/eloquent-bell-7uriq6`, vectors from `test-vectors-2026-12-01`):

| Engine | Recorded quotes | Generated | Mismatches |
|---|---|---|---|
| PVC | 20 (r4–r7) | 1,000 | 0 |
| Torch-on | 2 (r3, r7) | 1,500 | 0 |
| HDPE | 19 (draft4–draft8) | 1,500 | 0 |
| Ring beam | 1 | 800 | 0 |
| Reservoir (incl. wall design and roof structure, galv/Aluzinc, PVC/HDPE liner) | 45 (r14, r15, r15+HDPE liner) | 120 | 0 |

Of the 90 recorded quotes, 7 no longer reproduce in the current Python code itself (the calculators
changed after those quotes were made); they are excluded from parity and are covered by the
separate "sent quote agreement" test planned for Phase 1 acceptance. Reservoir quotes priced with the
HDPE-liner overlay replay from the base version plus the overlay; one HDPE quote with a job-specific
GP overlay (`+job-15gp`) has no parameter file and is skipped.

The reservoir engine supports the current roof method only (full-span tapered trusses, checks v3,
parameter versions r14 and r15). Older roof schemes (rafters, radial trusses) are refused with a clear
error. Engineering checks use floats with Python's rounding and summation (`pyfloat.ts`).

## Engines
| File | Python source |
|---|---|
| `core.ts` | shared rounding, GP scale and solver from `hdpe_pricing.py` |
| `pvc.ts` | `pvc_pricing.py` |
| `torch-on.ts` | `torch_on_pricing.py` |
| `hdpe.ts` | `hdpe_pricing.py` + `hdpe_stock.py` (stock ledgers passed in by the caller) |
| `ringbeam.ts` | `ringbeam_pricing.py` |
| `reservoir.ts` | `reservoir_pricing.py` + `validators.py` |
| `wall-design.ts` | `wall_design.py` |
| `roof.ts` | `roof_structure.py` (full-span v3 path) |
| `pyfloat.ts` | Python float `round`, `sum`, `hypot`, trig semantics |
