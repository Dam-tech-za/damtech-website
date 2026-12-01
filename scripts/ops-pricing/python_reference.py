"""Run the operations repository's Python calculators on a list of cases (parity reference).

Usage: python3 -I scripts/ops-pricing/python_reference.py OPS_REPO CASES.json OUT.json

CASES.json: [{"id", "engine", "version", "as_of", "input"}]. The parameter file is the one whose
"version" equals the case's version. Nothing here is committed with numbers: the operations
repository is private and is read from its local checkout.
"""
import datetime
import glob
import importlib
import json
import sys

ops, cases_path, out_path = sys.argv[1:4]
sys.path.insert(0, ops)
MODS = {
    "pvc": ("pricing.pvc_pricing", "price_pvc", "load_parameters"),
    "torch_on": ("pricing.torch_on_pricing", "price_torch_on", "load_parameters"),
    "hdpe": ("pricing.hdpe_pricing", "price_hdpe", "load_parameters"),
    "reservoir": ("pricing.reservoir_pricing", "price_reservoir", "load_parameters"),
    "ringbeam": ("pricing.ringbeam_pricing", "price", "load"),
}
files = {}
for f in glob.glob(f"{ops}/pricing/parameters/*.json"):
    try:
        files[json.load(open(f))["version"]] = f
    except Exception:
        pass
out = []
for c in json.load(open(cases_path)):
    mod, fn, loader = MODS[c["engine"]]
    m = importlib.import_module(mod)
    try:
        p = getattr(m, loader)(files[c["version"]])
        kw = {} if c["engine"] == "ringbeam" else {"as_of": datetime.date.fromisoformat(c["as_of"])}
        res = getattr(m, fn)(c["input"], p, **kw)
        out.append({"id": c["id"], "ok": True, "result": json.loads(json.dumps(res, default=str))})
    except Exception as e:  # InputError and friends: the TS engine must refuse the same inputs
        out.append({"id": c["id"], "ok": False, "error": type(e).__name__, "message": str(e)})
json.dump(out, open(out_path, "w"))
