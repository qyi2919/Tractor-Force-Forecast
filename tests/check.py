"""Run from any directory with Python 3.9 or newer. No field records required."""
import csv
import hashlib
import json
import math
import re
from pathlib import Path

root = Path(__file__).resolve().parents[1]
index = (root / "index.html").read_text(encoding="utf-8")
assert '<html lang="en">' in index
for file in ("index.html", "README.md", "app.js", "demo.js", "csv.js", "styles.css"):
    assert not re.search(r"[\u3400-\u9fff\u3000-\u303f]", (root / file).read_text(encoding="utf-8")), file
for file, digest in re.findall(r'"\./([\w.-]+)\?v=([0-9a-f]{12})"', index):
    assert hashlib.sha256((root / file).read_bytes()).hexdigest()[:12] == digest, file
assert "globalThis.MODEL_PARAMS=" not in index and "globalThis.LOCAL_DATA=" not in index
assert "connect-src 'none'" in index
def data(file, var):
    s = (root / file).read_text(encoding="utf-8")
    return json.loads(re.search(r"globalThis\." + var + r"\s*=\s*([^;]+);", s, re.S)[1])

examples = data("demo.js", "DEMOS")
assert [e["label"] for e in examples] == ["Varying load", "Steady pull", "Engagement and lift"]
for e in examples:
    assert len(e["f"]) == 1201 and len(e["p"]) == len(e["f"]) - 99
    assert all(math.isfinite(x) for x in e["f"] + e["p"])
    assert 99 <= e["first"] < len(e["f"]) - 20
with (root / "example.csv").open(encoding="utf-8-sig") as stream:
    rows = list(csv.DictReader(stream))
assert [float(r["force_N"]) for r in rows] == examples[0]["f"]
assert all(float(r["time_s"]) == i/20 for i,r in enumerate(rows))

# Sample scores must be calculated against the observations 20 points ahead.
for e in examples:
    n = len(e["f"]) - 119
    assert n == 1082
    a = sum(abs(e["f"][i+99]-e["f"][i+119]) for i in range(n))/n
    p = sum(abs(e["p"][i]-e["f"][i+119]) for i in range(n))/n
    print(e["label"], "A / M1101", round(a,2), round(p,2), "N")
    if e is examples[0]:
        assert (round(a,2),round(p,2)) == (971.89,961.80)
assert len(re.findall(r'\?v=[0-9a-f]{12}', index)) == 4
print("OK · static assets, demo windows, example CSV and MAE")
