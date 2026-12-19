"""Read a building's roof kind from the VWorld aerial tiles (level 19, 0.24 m a pixel) and measure how often it is right.

Usage: roofs.py --zone <zone> [--limit N] [--seed S]
Needs: the zone cut by zonecut.py (the GIS building shapes `vworld` and the register `register-title`) and the tiles of aerial_tiles.py.
For each GIS building shape the pixels inside the roof (shape shrunk by about 0.7 m) give colour, texture and ridge measures. A random forest
trained on buildings whose register roof is known (the parcel holds one building shape and one main-building row) gives the kind:
  평지붕 (register: (철근)콘크리트)   기와   슬레이트   금속·판넬 (register: 기타지붕 named 판넬, 샌드위치, 징크, 함석, 도단, 금속, 철판)
The model is trained on one half of the parcels and tested on the other half (parcels never split). For each kind the table gives precision and recall;
a kind is handed to facts only when its precision on the test half is at least 0.80 with at least 30 test buildings, and only the buildings whose
probability reaches the threshold that gives that precision.
Colour-only subtypes of a flat roof (녹색 방수, 회색, 옥상 정원) have no register value to test against; they are written with `evaluated: false` and are not handed over.
Output: F/sources/roofs/<zone>.json (accuracy table) and <zone>.ndjson.gz (one line per building: pnu, a0, centre, kind, probability, passed, colour).
"""
import argparse
import gzip
import json
import math
import random
import sys
from collections import Counter, OrderedDict
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
import ledger
import registry as R
import zonecut

Z = 19
SCALE = 2 ** Z * 256
KINDS = ["평지붕", "기와", "슬레이트", "금속"]
METAL = ("판넬", "패널", "샌드위치", "징크", "함석", "도단", "금속", "철판", "칼라", "스틸")


def to_pixels(points, tr):
    xs = np.array([p[0] for p in points])
    ys = np.array([p[1] for p in points])
    lon, lat = tr.transform(xs, ys)
    px = (lon + 180) / 360 * SCALE
    py = (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * SCALE
    return px, py


class Tiles:
    def __init__(self, folder, capacity=300):
        self.folder, self.cap, self.cache = Path(folder), capacity, OrderedDict()

    def get(self, x, y):
        k = (x, y)
        if k in self.cache:
            self.cache.move_to_end(k)
            return self.cache[k]
        p = self.folder / str(Z) / str(x) / f"{y}.jpeg"
        a = np.asarray(Image.open(p).convert("RGB")) if p.is_file() else None
        self.cache[k] = a
        if len(self.cache) > self.cap:
            self.cache.popitem(last=False)
        return a

    def crop(self, x0, y0, x1, y1):
        w, h = x1 - x0, y1 - y0
        canvas = np.zeros((h, w, 3), np.uint8)
        for tx in range(x0 // 256, (x1 - 1) // 256 + 1):
            for ty in range(y0 // 256, (y1 - 1) // 256 + 1):
                t = self.get(tx, ty)
                if t is None:
                    return None
                ax, ay = max(x0, tx * 256), max(y0, ty * 256)
                bx, by = min(x1, tx * 256 + 256), min(y1, ty * 256 + 256)
                canvas[ay - y0:by - y0, ax - x0:bx - x0] = t[ay - ty * 256:by - ty * 256, ax - tx * 256:bx - tx * 256]
        return canvas


def features(img, mask, area):
    from scipy import ndimage
    m = mask
    rgb = img[m].astype(np.float32)
    if len(rgb) < 12:
        return None
    r, g, b = rgb[:, 0], rgb[:, 1], rgb[:, 2]
    mx, mn = rgb.max(1), rgb.min(1)
    v = mx / 255
    s = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1), 0)
    hue = np.zeros(len(rgb))
    d = np.maximum(mx - mn, 1e-6)
    hue = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    lum = (0.299 * img[..., 0] + 0.587 * img[..., 1] + 0.114 * img[..., 2]).astype(np.float32)
    gy, gx = np.gradient(ndimage.gaussian_filter(lum, 0.7))
    mag = np.hypot(gx, gy)[m]
    lap = ndimage.laplace(lum)[m]
    jxx, jyy, jxy = (gx[m] ** 2).mean(), (gy[m] ** 2).mean(), (gx[m] * gy[m]).mean()
    tr_, det = jxx + jyy, jxx * jyy - jxy ** 2
    lam = tr_ / 2 + np.array([1, -1]) * math.sqrt(max(tr_ ** 2 / 4 - det, 0))
    coherence = (lam[0] - lam[1]) / (lam[0] + lam[1] + 1e-6)
    ang = np.degrees(np.arctan2(gy[m], gx[m])) % 180
    hist = np.histogram(ang, bins=18, range=(0, 180), weights=mag)[0]
    hist = hist / (hist.sum() + 1e-6)
    sat_green = (g > r + 6) & (g > b + 6)
    return [area, len(rgb), r.mean(), g.mean(), b.mean(), r.std(), g.std(), b.std(),
            np.sin(np.radians(hue)).mean(), np.cos(np.radians(hue)).mean(), s.mean(), s.std(), v.mean(), np.percentile(v, 10), np.percentile(v, 90),
            sat_green.mean(), ((hue < 35) & (s > .3)).mean(), (s < .12).mean(), (v < .25).mean(), (v > .75).mean(),
            mag.mean(), mag.std(), lap.var(), coherence, hist.max(), (hist ** 2).sum()]


NAMES = ["areaM2", "pixels", "R", "G", "B", "Rstd", "Gstd", "Bstd", "hueSin", "hueCos", "sat", "satStd", "val", "val10", "val90", "greenFrac", "clayFrac", "grayFrac", "darkFrac", "brightFrac",
         "grad", "gradStd", "lapVar", "coherence", "orientPeak", "orientEnergy"]


def label_of(row):
    top, other = (row.get("지붕코드명") or "").strip(), (row.get("기타지붕명") or "").strip()
    if top == "(철근)콘크리트":
        return "평지붕"
    if top == "기와":
        return "기와"
    if top == "슬레이트":
        return "슬레이트"
    if top == "기타지붕" and any(w in other for w in METAL):
        return "금속"
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--zone", required=True)
    ap.add_argument("--limit", type=int)
    ap.add_argument("--seed", type=int, default=7)
    args = ap.parse_args()
    zone = args.zone
    from sklearn.ensemble import RandomForestClassifier
    from pyproj import Transformer
    tr = Transformer.from_crs(5186, 4326, always_xy=True)
    led = ledger.fdir_ledger(zone)
    vw, reg_rows = [], []
    for e in led["entries"]:
        if e["source"] == "vworld" and e["file"].endswith(".shp") and e["extract"]:
            vw = list(ledger.read_data(zone, e["extract"]))
        if e["source"] == "register-title" and e["extract"]:
            reg_rows = list(ledger.read_data(zone, e["extract"]))
    by_addr = {}
    for r in reg_rows:
        f = r["f"]
        if f.get("주부속구분코드명") == "주건축물":
            by_addr.setdefault(f.get("대지위치", "").strip(), []).append(f)
    per_pnu = Counter((b["f"].get("A2") or "").strip() for b in vw)
    folder = R.factory_dir() / "sources" / "downloads" / "vworld-tiles" / zone
    tiles = Tiles(folder)
    items = []
    for i, b in enumerate(vw):
        g = b.get("g") or []
        if len(g) < 4:
            continue
        f = b["f"]
        pnu = (f.get("A2") or "").strip()
        a4 = (f.get("A4") or "").strip()
        label = None
        structure = None
        rows_here = by_addr.get(ledger.jibun(pnu, a4), []) if pnu and a4 else []
        structs = {(r.get("구조코드명") or "").strip() for r in rows_here}
        if len(structs) == 1 and "" not in structs:
            structure = structs.pop()
        try:
            floors = int(float(f.get("A26") or 0))
        except ValueError:
            floors = 0
        if pnu and a4 and per_pnu[pnu] == 1:
            rows = rows_here
            kinds = {label_of(r) for r in rows}
            if len(rows) >= 1 and len(kinds) == 1 and None not in kinds:
                label = kinds.pop()
        items.append({"i": i, "g": g, "pnu": pnu, "a0": f.get("A0"), "x": b.get("x"), "y": b.get("y"), "label": label, "structure": structure, "floors": floors})
    if args.limit:
        random.Random(args.seed).shuffle(items)
        items = items[:args.limit]
    # visit buildings tile by tile so decoded tiles stay in the cache
    order = []
    for it in items:
        px, py = to_pixels(it["g"], tr)
        it["px"], it["py"] = px, py
        order.append((int(px.mean() // 256), int(py.mean() // 256), it))
    order.sort(key=lambda t: (t[0], t[1]))
    X, rows_out, skipped = [], [], Counter()
    from shapely.geometry import Polygon
    from scipy import ndimage
    for _, _, it in order:
        px, py = it["px"], it["py"]
        x0, x1, y0, y1 = int(px.min()) - 1, int(px.max()) + 2, int(py.min()) - 1, int(py.max()) + 2
        if x1 - x0 > 700 or y1 - y0 > 700:
            skipped["too big"] += 1
            continue
        img = tiles.crop(x0, y0, x1, y1)
        if img is None:
            skipped["no tile"] += 1
            continue
        pm = Image.new("L", (x1 - x0, y1 - y0), 0)
        ImageDraw.Draw(pm).polygon([(float(a - x0), float(b - y0)) for a, b in zip(px, py)], fill=1)
        mask = np.asarray(pm, bool)
        for k in (3, 2, 1):
            er = ndimage.binary_erosion(mask, iterations=k)
            if er.sum() >= 20:
                break
        else:
            skipped["too small"] += 1
            continue
        area = float(Polygon(it["g"]).area) if len(it["g"]) >= 4 else 0.0
        ft = features(img, er, area)
        if ft is None:
            skipped["too few pixels"] += 1
            continue
        X.append(ft)
        rows_out.append(it)
    X = np.array(X, np.float32)
    labelled = [k for k, it in enumerate(rows_out) if it["label"]]
    pnus = sorted({rows_out[k]["pnu"] for k in labelled})
    rnd = random.Random(args.seed)
    rnd.shuffle(pnus)
    train_p = set(pnus[: len(pnus) // 2])
    tr_idx = [k for k in labelled if rows_out[k]["pnu"] in train_p]
    te_idx = [k for k in labelled if rows_out[k]["pnu"] not in train_p]
    clf = RandomForestClassifier(n_estimators=300, min_samples_leaf=2, class_weight="balanced_subsample", n_jobs=2, random_state=args.seed)
    clf.fit(X[tr_idx], [rows_out[k]["label"] for k in tr_idx])
    classes = list(clf.classes_)
    P_te = clf.predict_proba(X[te_idx])
    truth = [rows_out[k]["label"] for k in te_idx]
    table = {}
    for ci, c in enumerate(classes):
        n_true = sum(1 for t in truth if t == c)
        # the lowest probability threshold at which precision of predicting c reaches 0.80, among thresholds that keep 30 test buildings
        best = None
        for th in [x / 100 for x in range(30, 100, 2)]:
            sel = [j for j in range(len(te_idx)) if classes[int(np.argmax(P_te[j]))] == c and P_te[j][ci] >= th]
            if len(sel) < 30:
                continue
            prec = sum(1 for j in sel if truth[j] == c) / len(sel)
            if prec >= .8:
                best = {"threshold": th, "selected": len(sel), "precision": round(prec, 3), "recall": round(sum(1 for j in sel if truth[j] == c) / max(n_true, 1), 3)}
                break
        pred_all = [j for j in range(len(te_idx)) if classes[int(np.argmax(P_te[j]))] == c]
        table[c] = {"testTrue": n_true, "trainTrue": sum(1 for k in tr_idx if rows_out[k]["label"] == c), "predictedAtArgmax": len(pred_all),
                    "precisionAtArgmax": round(sum(1 for j in pred_all if truth[j] == c) / len(pred_all), 3) if pred_all else None,
                    "recallAtArgmax": round(sum(1 for j in pred_all if truth[j] == c) / max(n_true, 1), 3), "handedToFacts": best}
    # the tile-roof reading restricted to wooden buildings of at most two floors (the register's structure and the GIS floors)
    def wood_low(k):
        st, fl = rows_out[k]["structure"] or "", rows_out[k]["floors"]
        return "목" in st and 0 < fl <= 2
    ci = classes.index("기와")
    wl = [j for j, k in enumerate(te_idx) if wood_low(k)]
    wood_th = None
    wood_table = {"testBuildings": len(wl), "testTile": sum(1 for j in wl if truth[j] == "기와")}
    for th in [x / 100 for x in range(50, 100, 2)]:
        sel = [j for j in wl if classes[int(np.argmax(P_te[j]))] == "기와" and P_te[j][ci] >= th]
        if len(sel) < 30:
            continue
        prec = sum(1 for j in sel if truth[j] == "기와") / len(sel)
        if prec >= .9:
            wood_th = {"threshold": th, "selected": len(sel), "precision": round(prec, 3), "recall": round(sum(1 for j in sel if truth[j] == "기와") / max(wood_table["testTile"], 1), 3)}
            break
    wood_table["handedToFacts"] = wood_th
    pa = [j for j in wl if classes[int(np.argmax(P_te[j]))] == "기와"]
    wood_table["precisionAtArgmax"] = round(sum(1 for j in pa if truth[j] == "기와") / len(pa), 3) if pa else None
    non_wood = [j for j, k in enumerate(te_idx) if rows_out[k]["structure"] and not wood_low(k) and "목" not in rows_out[k]["structure"]]
    pn_ = [j for j in non_wood if classes[int(np.argmax(P_te[j]))] == "기와"]
    wood_table["nonWoodTilePredicted"] = len(pn_)
    wood_table["nonWoodTilePrecision"] = round(sum(1 for j in pn_ if truth[j] == "기와") / len(pn_), 3) if pn_ else None
    acc = sum(1 for j in range(len(te_idx)) if classes[int(np.argmax(P_te[j]))] == truth[j]) / max(len(te_idx), 1)
    conf = Counter((truth[j], classes[int(np.argmax(P_te[j]))]) for j in range(len(te_idx)))
    # final model on all labelled buildings predicts every building; thresholds come from the held-out half
    clf2 = RandomForestClassifier(n_estimators=300, min_samples_leaf=2, class_weight="balanced_subsample", n_jobs=2, random_state=args.seed)
    clf2.fit(X[labelled], [rows_out[k]["label"] for k in labelled])
    P = clf2.predict_proba(X)
    out = R.factory_dir() / "sources" / "roofs"
    out.mkdir(parents=True, exist_ok=True)
    with gzip.open(out / f"{zone}.ndjson.gz", "wt", encoding="utf-8") as fh:
        for k, it in enumerate(rows_out):
            pi = int(np.argmax(P[k]))
            kind, prob = clf2.classes_[pi], float(P[k][pi])
            h = table[kind]["handedToFacts"]
            passed = bool(h and prob >= h["threshold"])
            if kind == "기와":
                # a tile roof is handed over only for wooden buildings of two floors or less, above the threshold measured for that group; a register structure that is not wood stops it
                passed = bool(wood_th and wood_low(k) and prob >= wood_th["threshold"])
            r, g_, b_ = (int(round(v)) for v in X[k][2:5])
            green, tex = X[k][NAMES.index("greenFrac")], X[k][NAMES.index("grad")]
            sub = None
            if kind == "평지붕":
                sub = "옥상 정원" if green > .45 and tex > 9 else "녹색 방수" if green > .45 else "회색"
            fh.write(json.dumps({"pnu": it["pnu"], "a0": it["a0"], "center": [it["x"], it["y"]], "kind": kind, "p": round(prob, 3), "passed": passed, "rgb": f"#{r:02x}{g_:02x}{b_:02x}",
                                 "subtype": sub, "subtypeEvaluated": False}, ensure_ascii=False, separators=(",", ":")) + "\n")
    report = {"zone": zone, "buildings": len(vw), "measured": len(rows_out), "skipped": dict(skipped), "labelled": len(labelled), "trainParcels": len(train_p), "testBuildings": len(te_idx),
              "testAccuracyAtArgmax": round(acc, 3), "perKind": table, "confusion": {f"{a}->{b}": n for (a, b), n in sorted(conf.items())},
              "labelCounts": dict(Counter(rows_out[k]["label"] for k in labelled)), "features": NAMES,
              "importance": {n: round(float(v), 3) for n, v in sorted(zip(NAMES, clf2.feature_importances_), key=lambda t: -t[1])[:10]},
              "tileOnWoodLowRise": wood_table, "passedBuildings": None}
    passed_n = Counter()
    with gzip.open(out / f"{zone}.ndjson.gz", "rt", encoding="utf-8") as fh:
        for line in fh:
            d = json.loads(line)
            if d["passed"]:
                passed_n[d["kind"]] += 1
    report["passedBuildings"] = dict(passed_n)
    (out / f"{zone}.json").write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
