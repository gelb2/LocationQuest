"""Reports over the finished facts: how well the floor-height table predicts a measured height, what the buildings with neither
floors nor height are, the neighbour-height rule, the names of the tall buildings."""
import json
import statistics
from collections import Counter, defaultdict

from . import rules, storey
from .paths import OUT
from .vworld import FIELDS, Index, properties


def quantile(values, q):
    values = sorted(values)
    return values[min(len(values) - 1, int(q * len(values)))] if values else None


def summarize(errors, rel):
    return {"count": len(errors), "medianAbsErrM": round(statistics.median(abs(e) for e in errors), 2), "p90AbsErrM": round(quantile([abs(e) for e in errors], .9), 2),
            "medianRelErr": round(statistics.median(rel), 3), "p90RelErr": round(quantile(rel, .9), 3), "biasM": round(statistics.median(errors), 2)}


def storey_accuracy():
    """Height of the buildings that have both a measured height and floors, predicted as floors * table + 0.6 and as floors * 3.2 + 0.6."""
    table = storey.load()
    ix = Index()
    rows = defaultdict(list)
    for row in range(len(ix.sf)):
        if not ix.keep[row]:
            continue
        p = properties(ix.sf.record(row, FIELDS))
        if not (p["heightM"] > 0 and p["floors"] > 0 and rules.height_reason(p["heightM"], p["floors"], p["use"]) is None):
            continue
        per, key = storey.floor_height(table, p["use"], p["approved"], p["floors"])
        actual = p["heightM"]
        for group in ("전체", f"용도:{p['use']}", f"연대:{storey.decade(p['approved']) or '?'}", f"층수:{storey.band(p['floors'])}"):
            rows[group].append((p["floors"] * per + .6 - actual, p["floors"] * 3.2 + .6 - actual, actual))
    out = {}
    for group, items in sorted(rows.items()):
        if len(items) < 30:
            continue
        out[group] = {"table": summarize([a for a, _, _ in items], [abs(a) / h for a, _, h in items]),
                      "fixed3.2": summarize([b for _, b, _ in items], [abs(b) / h for _, b, h in items])}
    return out


def tiles_report(store):
    x_area, x_kind, x_use, x_shops, x_named, x_tile = [], Counter(), Counter(), 0, 0, Counter()
    neighbours = Counter()
    tall = Counter()
    derived_total = measured_total = 0
    for tile in store.tiles():
        for key, e in store.tile(tile)["buildings"].items():
            h = e["height"]
            if h["from"] in ("v", "r", "o", "u"):
                measured_total += 1
            elif h["from"] in ("F", "N"):
                derived_total += 1
            if h["from"] == "N":
                neighbours["applied"] += 1
            if e["floors"]["from"] == "x":
                x_area.append(e["id"]["areaM2"])
                x_tile[tile] += 1
                x_kind[e["x"]["kind"]] += 1
                x_use[e["use"]["use"] or "(용도 없음)"] += 1
                x_shops += bool(e["shops"])
                x_named += bool(e["name"]["use"])
            if (h["use"] or 0) >= rules.TALL_BUILDING_M:
                tall["buildings"] += 1
                tall["named" if e["name"]["use"] else "unnamed"] += 1
                if e["name"]["from"]:
                    tall[f"from:{e['name']['from']}"] += 1
    return {
        "heightFromMeasuredSource": measured_total, "heightComputed": derived_total, "heightFromNeighbour": dict(neighbours),
        "neitherFloorsNorHeight": {"count": len(x_area), "byKind": dict(x_kind), "areaM2": {q: quantile(x_area, q) for q in (.1, .25, .5, .75, .9, .99)},
                                   "under40m2": sum(a < 40 for a in x_area), "under120m2": sum(a < 120 for a in x_area), "over500m2": sum(a >= 500 for a in x_area),
                                   "tilesTop15": dict(x_tile.most_common(15)), "tileCount": len(x_tile), "withShops": x_shops, "named": x_named,
                                   "byUse": dict(x_use.most_common(12))},
        "tallBuildings": dict(tall),
    }


def run():
    from .store import Facts
    result = {"storeyAccuracy": storey_accuracy(), **tiles_report(Facts())}
    (OUT / "report.json").write_text(json.dumps(result, ensure_ascii=False, indent=1, sort_keys=True))
    return result
