"""Measure how well the downloaded public sources give a building's height and floors, against buildings whose height is recorded.

Usage: height_eval.py --zone <zone>      (zonecut.py must have cut the zone: vworld, solar-2018, gba, apartments)
Truth     the zone's GIS building shapes (vworld) whose height column A16 is above 0 (the register's measured height) and whose floors A26 are above 0.
Baseline  floors x 3.2 m, what the map does when a building has floors and no height.
Solar     the Seoul 2018 solar-energy map (OA-15944): the row whose point lies in the building shape (the row with the nearest footprint area when several do).
GBA       GlobalBuildingAtlas LoD1: the footprint that overlaps the building shape most (intersection over the smaller area at least 0.5).
Floors    한국부동산원 단지 식별정보 동정보 (apartments, 연립, 다세대): the 동 rows of the building's parcel, when the parcel holds one building shape and one 동 row.
Output: F/sources/height-eval/<zone>.json and a table. A source is `usable` in a bin when it beats the baseline there in both median and 90th-percentile error (at least 30 buildings).
"""
import argparse
import gzip
import json
import statistics
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import ledger
import registry as R

FLOOR_H = 3.2


def load(zone, group, name_part):
    led = ledger.fdir_ledger(zone)
    out = []
    for e in led["entries"]:
        if e["source"] == group and name_part in e["file"] and e.get("extract"):
            out.extend(ledger.read_data(zone, e["extract"]))
    return out


def fnum(v):
    try:
        return float(str(v).replace(",", "").strip())
    except ValueError:
        return None


def pct(vals, q):
    vals = sorted(vals)
    return vals[min(len(vals) - 1, int(len(vals) * q))]


def stats(errs):
    if not errs:
        return None
    a = [abs(e) for e in errs]
    return {"n": len(a), "median": round(statistics.median(a), 2), "p90": round(pct(a, .9), 2), "bias": round(statistics.mean(errs), 2)}


def bins_of(rows, key, edges, labels):
    out = {}
    for lab in labels:
        out[lab] = []
    for r in rows:
        v = r[key]
        for hi, lab in zip(edges, labels):
            if v < hi:
                out[lab].append(r)
                break
    return out


def main():
    from shapely.geometry import Polygon, Point
    from shapely import STRtree
    ap = argparse.ArgumentParser()
    ap.add_argument("--zone", required=True)
    args = ap.parse_args()
    zone = args.zone
    vw = []
    for rec in load(zone, "vworld", ".shp"):
        g = rec.get("g") or []
        if len(g) < 4:
            continue
        poly = Polygon(g)
        if not poly.is_valid:
            poly = poly.buffer(0)
        if poly.is_empty or poly.area < 5:
            continue
        f = rec["f"]
        vw.append({"poly": poly, "h": fnum(f.get("A16")) or 0, "fl": int(fnum(f.get("A26")) or 0), "pnu": (f.get("A2") or "").strip(), "block": f.get("A25", ""), "name": f.get("A24", "")})
    tree = STRtree([b["poly"] for b in vw])
    print(f"브이월드 건물 {len(vw):,}채(구역)", file=sys.stderr)
    # solar points
    solar = {}
    n_solar = 0
    for rec in load(zone, "solar-2018", ".zip"):
        f = rec["f"]
        h, fl = fnum(f.get("건물높이")), fnum(f.get("층수"))
        if h is None or rec.get("x") is None:
            continue
        n_solar += 1
        pt = Point(rec["x"], rec["y"])
        for i in tree.query(pt, predicate="within"):
            vb = vw[i]
            area = fnum(f.get("건물면적")) or 0
            cur = solar.get(i)
            if cur is None or abs(area - vb["poly"].area) < abs(cur["area"] - vb["poly"].area):
                solar[i] = {"h": h, "fl": fl, "area": area}
    # GBA
    gba = {}
    n_gba = 0
    for rec in load(zone, "gba", ".parquet"):
        g = rec.get("g") or []
        h = fnum(rec["f"].get("height"))
        if len(g) < 4 or h is None or h < 0:
            continue
        n_gba += 1
        gp = Polygon(g)
        if not gp.is_valid:
            gp = gp.buffer(0)
        if gp.is_empty:
            continue
        best = None
        for i in tree.query(gp, predicate="intersects"):
            inter = gp.intersection(vw[i]["poly"]).area
            share = inter / max(1e-9, min(gp.area, vw[i]["poly"].area))
            if share >= .5 and (best is None or inter > best[0]):
                best = (inter, i)
        if best and (best[1] not in gba or best[0] > gba[best[1]]["inter"]):
            gba[best[1]] = {"h": h, "var": fnum(rec["f"].get("var")), "inter": best[0], "source": rec["f"].get("source")}
    # floors of apartments by parcel
    base_rows = {}
    for rec in load(zone, "apartments", "15106861"):
        f = rec["f"]
        pnu = (f.get("필지고유번호") or "").strip()
        base_rows.setdefault(pnu, []).append((f.get("단지고유번호") or "").strip())
    dong = {}
    import csv
    raw = R.factory_dir() / "sources" / "downloads" / "public-data" / "15106866.bin"  # the 동 rows carry no address, so they are joined by complex number from the whole file
    wanted = {c for cs in base_rows.values() for c in cs}
    with open(raw, encoding="cp949", newline="") as fh:
        reader = csv.reader(fh)
        next(reader)
        for row in reader:
            c = row[0].strip()
            if c in wanted:
                dong.setdefault(c, []).append(int(fnum(row[4]) or 0))
    parcels = {}
    for i, b in enumerate(vw):
        parcels.setdefault(b["pnu"], []).append(i)
    floors_apt = {}
    for pnu, complexes in base_rows.items():
        idx = parcels.get(pnu, [])
        rows = [fl for c in complexes for fl in dong.get(c, [])]
        if len(idx) == 1 and len(rows) == 1 and rows[0] > 0:
            floors_apt[idx[0]] = rows[0]
    # truth set
    truth = [i for i, b in enumerate(vw) if b["h"] > 0 and b["fl"] > 0]
    rows = []
    for i in truth:
        b = vw[i]
        r = {"i": i, "h": b["h"], "fl": b["fl"], "base": b["fl"] * FLOOR_H - b["h"]}
        if i in solar:
            r["solar"] = solar[i]["h"] - b["h"]
            r["solar_h"] = solar[i]["h"]
            r["solar_fl"] = solar[i]["fl"]
        if i in gba:
            r["gba"] = gba[i]["h"] - b["h"]
            r["gba_h"] = gba[i]["h"]
        rows.append(r)
    # a predictor for buildings with no floors: the median height of the zone's measured buildings in the same footprint-area bin (in-sample, so it favours the predictor)
    edges = [50, 100, 200, 400, 800, 10 ** 9]
    def abin(a):
        return next(k for k, e in enumerate(edges) if a < e)
    by_area = {}
    for i in truth:
        by_area.setdefault(abin(vw[i]["poly"].area), []).append(vw[i]["h"])
    med = {k: statistics.median(v) for k, v in by_area.items()}
    for r in rows:
        r["area"] = med[abin(vw[r["i"]]["poly"].area)] - r["h"]
    report = {"zone": zone, "vworldBuildings": len(vw), "truth": len(truth), "solarRowsInZone": n_solar, "gbaFootprintsInZone": n_gba,
              "solarMatched": sum(1 for i in truth if i in solar), "gbaMatched": sum(1 for i in truth if i in gba), "tables": {}}
    labels_fl = ["1-2층", "3-5층", "6-10층", "11층 이상"]
    for by, key, edges, labels in (("truth_floors", "fl", [3, 6, 11, 10 ** 6], labels_fl),
                                   ("truth_height", "h", [6, 12, 25, 50, 10 ** 6], ["6m 미만", "6-12m", "12-25m", "25-50m", "50m 이상"])):
        table = {}
        for lab, rs in bins_of(rows, key, edges, labels).items():
            base = stats([r["base"] for r in rs])
            entry = {"baseline": base}
            for src in ("solar", "gba"):
                got = [r for r in rs if src in r]
                s = stats([r[src] for r in got])
                b2 = stats([r["base"] for r in got])
                entry[src] = s
                entry[src + "_baseline_same_buildings"] = b2
                entry[src + "_usable"] = bool(s and b2 and s["n"] >= 30 and s["median"] < b2["median"] and s["p90"] < b2["p90"])
            table[lab] = entry
        report["tables"][by] = table
    # by the source's own height (what the factory sees when it has no floors)
    own = {}
    for src, key in (("solar", "solar_h"), ("gba", "gba_h")):
        got = [r for r in rows if src in r]
        t = {}
        for lab, rs in bins_of(got, key, [6, 12, 25, 50, 10 ** 6], ["6m 미만", "6-12m", "12-25m", "25-50m", "50m 이상"]).items():
            s, b = stats([r[src] for r in rs]), stats([r["base"] for r in rs])
            t[lab] = {"source": s, "baseline_same_buildings": b, "usable": bool(s and b and s["n"] >= 30 and s["median"] < b["median"] and s["p90"] < b["p90"])}
        own[src] = t
    report["tables"]["source_height"] = own
    report["no_floors_predictor"] = {"area_bin_median": stats([r["area"] for r in rows]), "solar": stats([r["solar"] for r in rows if "solar" in r]),
                                     "area_bin_median_on_solar_buildings": stats([r["area"] for r in rows if "solar" in r]),
                                     "gba": stats([r["gba"] for r in rows if "gba" in r]), "area_bin_median_on_gba_buildings": stats([r["area"] for r in rows if "gba" in r])}
    report["all"] = {"baseline": stats([r["base"] for r in rows]), "solar": stats([r["solar"] for r in rows if "solar" in r]), "gba": stats([r["gba"] for r in rows if "gba" in r])}
    # floors: solar floors and apartment floors against vworld floors where both exist
    fl_err = {"solar": [], "apartments": []}
    for i in solar:
        if vw[i]["fl"] > 0 and solar[i]["fl"]:
            fl_err["solar"].append(solar[i]["fl"] - vw[i]["fl"])
    for i, fl in floors_apt.items():
        if vw[i]["fl"] > 0:
            fl_err["apartments"].append(fl - vw[i]["fl"])
    report["floors"] = {k: {"n": len(v), "exact": round(sum(1 for e in v if e == 0) / len(v), 3) if v else None, "within1": round(sum(1 for e in v if abs(e) <= 1) / len(v), 3) if v else None} for k, v in fl_err.items()}
    # coverage: buildings in the zone with no height and no floors in vworld, and what the sources give them
    need_h = [i for i, b in enumerate(vw) if b["h"] <= 0]
    need_f = [i for i, b in enumerate(vw) if b["fl"] <= 0]
    report["coverage"] = {"noHeight": len(need_h), "noHeight_solar": sum(1 for i in need_h if i in solar), "noHeight_gba": sum(1 for i in need_h if i in gba),
                          "noFloors": len(need_f), "noFloors_solar": sum(1 for i in need_f if i in solar and solar[i]["fl"]), "noFloors_apartments": sum(1 for i in need_f if i in floors_apt),
                          "noFloors_gba_height": sum(1 for i in need_f if i in gba)}
    out = R.factory_dir() / "sources" / "height-eval"
    out.mkdir(parents=True, exist_ok=True)
    (out / f"{zone}.json").write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
