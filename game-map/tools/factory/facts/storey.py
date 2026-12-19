"""층높이표: the median height of a floor, by use and by the decade of approval, from the buildings that have both a height and
a floor count in V-World and whose height fits the range of 4.3. Replaces the fixed 3.2 m."""
import json
import statistics

from . import rules
from .paths import OUT
from .vworld import FIELDS, Index, properties

PATH = OUT / "storey-heights.json"
MIN_COUNT = 30
DEFAULT = 3.2


def band(floors):
    return "1" if floors == 1 else "2-4" if floors <= 4 else "5-10" if floors <= 10 else "11+"


def decade(date_text):
    return (int(date_text[:4]) // 10) * 10 if date_text[:4].isdigit() and rules.parse_date(date_text) else None


def build(path=PATH):
    ix = Index()
    groups = {}
    for row in range(len(ix.sf)):
        if not ix.keep[row]:
            continue
        p = properties(ix.sf.record(row, FIELDS))
        if p["heightM"] > 0 and p["floors"] > 0 and rules.height_reason(p["heightM"], p["floors"], p["use"]) is None:
            ratio = p["heightM"] / p["floors"]
            b = band(p["floors"])
            for key in (f"{p['use']}|{decade(p['approved']) or '?'}", f"{p['use']}|전체", "|전체",
                        f"{p['use']}|{decade(p['approved']) or '?'}|{b}", f"{p['use']}|전체|{b}", f"|전체|{b}"):
                groups.setdefault(key, []).append(ratio)
    table = {k: {"median": round(statistics.median(v), 2), "count": len(v)} for k, v in sorted(groups.items()) if len(v) >= MIN_COUNT}
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(table, ensure_ascii=False, sort_keys=True, separators=(",", ":")))
    return len(table)


def load(path=PATH):
    return json.loads(path.read_text()) if path.exists() else {}


def floor_height(table, use, approved, floors=None):
    """(metres per floor, table key). The cell of use, decade of approval and floor band (1, 2-4, 5-10, 11+) when it holds 30 buildings,
    then use and band, then use and decade, then the use, then the band, then 3.2. A one-floor hall is taller per floor than a four-floor
    shop of the same use, so the band comes first when the floors are known."""
    d = decade(approved or "")
    keys = []
    if floors:
        b = band(floors)
        keys += ([f"{use}|{d}|{b}", f"{use}|전체|{b}"] if use else []) + [f"|전체|{b}"]
    keys += ([f"{use}|{d}", f"{use}|전체"] if use else []) + ["|전체"]
    for key in keys:
        if key in table:
            return table[key]["median"], key
    return DEFAULT, "default"
