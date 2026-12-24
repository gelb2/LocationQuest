"""Read from the aerial tiles whether a roof stands where a GIS building shape is drawn: 있음 · 공사장 · 빈 땅 · 다른 건물.

Usage: presence.py --zone <zone> [--train-only] [--sample N]
Needs the zone cut by zonecut.py (vworld, register-title, closed-register) and the tiles of aerial_tiles.py.
Training: a roof is `present` for a shape whose address has a main-building row in the register and no closed (폐쇄말소) row; the examples of `no roof`
are the same shapes moved 25-70 m onto ground that no GIS building shape touches (roads, yards, parks, empty lots). A random forest on the pixels inside
the shape, the ring 0.5-2 m around it, the edge along its outline and the colour step across it gives the probability of a roof. The probability is measured
on shapes of other parcels than the training ones.
Kinds:  있음 (roof probability >= 0.6)  ·  다른 건물 (no roof in the shape but a roof in the ring 2-6 m around it, so another outline stands there)  ·
        공사장 (no roof; bare soil and bright tarps or machines: a high share of tan soil pixels with high texture or saturated blue/orange)  ·  빈 땅 (the rest).
The suspects are the shapes whose address has only closed rows (말소일자 in the register). `--sample N` writes N random suspects with a contact sheet for checking by eye.
Output: F/sources/roofs/<zone>-presence.json (accuracy) and <zone>-presence.ndjson.gz (a0, pnu, address, closedAt, kind, pRoof).
"""
import argparse
import gzip
import json
import math
import random
import sys
from collections import Counter
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from shapely.geometry import Polygon

sys.path[:0] = [str(Path(__file__).resolve().parent), str(Path(__file__).resolve().parents[1])]
import ledger
import registry as R
import roofs

NAMES = ["areaM2", "inR", "inG", "inB", "inStd", "inGrad", "inGreen", "inSoil", "inDark", "inBright", "inSat",
         "ringR", "ringG", "ringB", "ringGreen", "ringDark", "ringGrad", "ringBright",
         "edge", "edgeRatio", "colorStep", "lumStep", "inLap", "ringRoofLike",
         "lumRel", "stdRel", "farGreen", "farGray", "orientPeak", "orientAlign", "coherence", "lumRange"]


def hsv(rgb):
    mx, mn = rgb.max(1), rgb.min(1)
    s = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1), 0)
    return s, mx / 255


def crop_masks(it, tiles, tr, pad=40):
    px, py = roofs.to_pixels(it["g"], tr)
    x0, x1, y0, y1 = int(px.min()) - pad, int(px.max()) + pad + 1, int(py.min()) - pad, int(py.max()) + pad + 1
    if x1 - x0 > 760 or y1 - y0 > 760:
        return None
    img = tiles.crop(x0, y0, x1, y1)
    if img is None:
        return None
    pm = Image.new("L", (x1 - x0, y1 - y0), 0)
    ImageDraw.Draw(pm).polygon([(float(a - x0), float(b - y0)) for a, b in zip(px, py)], fill=1)
    return img, np.asarray(pm, bool), (x0, y0)


def feats(img, poly):
    inside = ndimage.binary_erosion(poly, iterations=2)
    if inside.sum() < 25:
        inside = poly
    if inside.sum() < 15:
        return None
    d2 = ndimage.binary_dilation(poly, iterations=2)
    d8 = ndimage.binary_dilation(poly, iterations=8)
    d26 = ndimage.binary_dilation(poly, iterations=26)
    ring = d8 & ~d2
    far = d26 & ~d8
    if ring.sum() < 20:
        return None
    lum = (0.299 * img[..., 0] + 0.587 * img[..., 1] + 0.114 * img[..., 2]).astype(np.float32)
    gy, gx = np.gradient(ndimage.gaussian_filter(lum, 0.8))
    mag = np.hypot(gx, gy)
    lap = ndimage.laplace(lum)
    edge_band = ndimage.binary_dilation(poly, iterations=2) & ~ndimage.binary_erosion(poly, iterations=2)
    rgb_in, rgb_r, rgb_f = img[inside].astype(np.float32), img[ring].astype(np.float32), img[far].astype(np.float32) if far.sum() else img[ring].astype(np.float32)
    s_in, v_in = hsv(rgb_in)
    s_r, v_r = hsv(rgb_r)

    def green(rgb):
        return float(((rgb[:, 1] > rgb[:, 0] + 6) & (rgb[:, 1] > rgb[:, 2] + 6)).mean())

    soil = float(((rgb_in[:, 0] > rgb_in[:, 2] + 12) & (rgb_in[:, 0] > 90) & (s_in > .12) & (s_in < .5)).mean())
    m_in, m_r = rgb_in.mean(0), rgb_r.mean(0)
    edge = float(mag[edge_band].mean())
    ring_g = float(mag[ring].mean())
    # how roof-like the ring is: uniform, not green, not dark
    ring_roof = float(((s_r < .35) & (v_r > .3) & (np.abs(rgb_r[:, 1] - rgb_r[:, 0]) < 30)).mean()) * (1 - green(rgb_r))
    far_rgb = img[far].astype(np.float32) if far.sum() else rgb_r
    far_lum = float((0.299 * far_rgb[:, 0] + 0.587 * far_rgb[:, 1] + 0.114 * far_rgb[:, 2]).mean())
    in_lum = float(lum[inside].mean())
    ang = (np.degrees(np.arctan2(gy[inside], gx[inside])) % 180)
    hist = np.histogram(ang, bins=36, range=(0, 180), weights=mag[inside])[0]
    hist = hist / (hist.sum() + 1e-6)
    peak = float(hist.max())
    # alignment of the dominant gradient direction with the outline's main edge direction
    ys_, xs_ = np.nonzero(poly)
    cov = np.cov(np.vstack([xs_, ys_]))
    w, v = np.linalg.eigh(cov)
    main = (math.degrees(math.atan2(v[1, 1], v[0, 1])) + 90) % 180
    dom = (np.argmax(hist) * 5 + 2.5)
    align = float(min(abs(dom - main) % 90, 90 - abs(dom - main) % 90))
    jxx, jyy, jxy = float((gx[inside] ** 2).mean()), float((gy[inside] ** 2).mean()), float((gx[inside] * gy[inside]).mean())
    tr_, det = jxx + jyy, jxx * jyy - jxy ** 2
    lam1 = tr_ / 2 + math.sqrt(max(tr_ ** 2 / 4 - det, 0))
    lam2 = tr_ / 2 - math.sqrt(max(tr_ ** 2 / 4 - det, 0))
    return [float(poly.sum()), *m_in, float(lum[inside].std()), float(mag[inside].mean()), green(rgb_in), soil, float((v_in < .25).mean()), float((v_in > .8).mean()), float(s_in.mean()),
            *m_r, green(rgb_r), float((v_r < .25).mean()), ring_g, float((v_r > .8).mean()),
            edge, edge / (ring_g + 1e-3), float(np.linalg.norm(m_in - m_r)), float(abs(lum[inside].mean() - lum[ring].mean())), float(lap[inside].var()), ring_roof,
            in_lum / (far_lum + 1), float(lum[inside].std() / (lum[far].std() + 1)) if far.sum() else 1.0, green(far_rgb), float((hsv(far_rgb)[1] < .25).mean()),
            peak, align, float((lam1 - lam2) / (lam1 + lam2 + 1e-6)), float(np.percentile(lum[inside], 95) - np.percentile(lum[inside], 5))]


def cover(p, tree, pl):
    best = 0.0
    for i in tree.query(p, predicate="intersects"):
        best = max(best, p.intersection(pl[i]).area / max(p.area, 1e-6))
    return round(best, 2)


def osm_buildings(polys):
    """The OSM building outlines (EPSG:5186) of the tiles the shapes stand on, from the cut the facts step made (`python -m facts shards`)."""
    from shapely.geometry import Polygon
    from shapely.ops import unary_union
    from facts import grid, shards
    tiles = {t for p in polys if not p.is_empty for t in grid.tiles_touching(*p.bounds)}
    rows = {q["id"]: q for t in sorted(tiles) for q in shards.read("osm-buildings", t)}
    if not rows:
        raise SystemExit("OSM 건물 조각이 없다: python -m facts 의 조각 나누기를 먼저 돌린다")
    return [unary_union([Polygon(o, h).buffer(0) for o, h in q["p"]]) for q in rows.values()]


def kind_of(p, ft):
    if p >= .6:
        return "있음"
    if ft[NAMES.index("ringRoofLike")] > .55 and ft[NAMES.index("edgeRatio")] < 1.2:
        return "다른 건물"
    return "공사장" if construction(ft) else "빈 땅"


def judge_keys(path, zone, items, polys, tiles, tr, final, led, load):
    """The shapes named by building key: kind, roof probability, overlap with the 2024 NGII and the OSM building footprints, and `gone`
    (probability under 0.15 and no footprint of either source on it)."""
    from shapely.geometry import Polygon
    from shapely import STRtree
    if str(path).endswith(".ndjson.gz"):
        with gzip.open(path, "rt", encoding="utf-8") as fh:
            spec = {"dl": [{"key": json.loads(l)["key"], "decision": "candidate"} for l in fh if l.strip()], "rem": {}}
    else:
        spec = json.loads(Path(path).read_text(encoding="utf-8"))
    groups = {"candidate": [d["key"] for d in spec.get("dl", []) if d.get("decision") == "candidate"],
              "replaced": [k for k, v in spec.get("rem", {}).items() if v.get("reason") != "demolished"],
              "demolished": [k for k, v in spec.get("rem", {}).items() if v.get("reason") == "demolished"]}
    ng, po = load("ngii-building", "B0010000"), osm_buildings(polys)
    pn = [Polygon(r["g"]).buffer(0) for r in ng if len(r.get("g") or []) >= 4]
    tn, to = STRtree(pn), STRtree(po)
    by = {}
    for k, it in enumerate(items):
        try:
            by[f"{it['pnu'][:5]}{int(it['a0']):08d}0"] = k
        except (TypeError, ValueError):
            pass
    out = []
    for grp, keys in groups.items():
        for key in keys:
            k = by.get(key.split("/", 1)[-1])
            if k is None:
                out.append({"key": key, "group": grp, "kind": None, "why": "no shape in the zone"})
                continue
            m = crop_masks(items[k], tiles, tr)
            ft = feats(m[0], m[1]) if m else None
            if ft is None:
                out.append({"key": key, "group": grp, "kind": None, "why": "no pixels"})
                continue
            p = float(final.predict_proba(np.array([ft], np.float32))[0][1])
            cn, co = cover(polys[k], tn, pn), cover(polys[k], to, po)
            gone = bool(p < .15 and cn == 0 and co == 0)
            label = "roof" if p >= .8 else "gone" if gone else "unknown"
            out.append({"key": key, "group": grp, "kind": kind_of(p, ft), "pRoof": round(p, 3), "ngii2024Cover": cn, "osmCover": co, "gone": gone, "label": label})
    d = R.factory_dir() / "sources" / "roofs"
    with gzip.open(d / f"{zone}-presence-keys.ndjson.gz", "wt", encoding="utf-8") as fh:
        for o in out:
            fh.write(json.dumps(o, ensure_ascii=False, separators=(",", ":")) + "\n")
    if str(path).endswith(".ndjson.gz"):  # the list of facts' undecided buildings: key, label, probability
        with gzip.open(d / f"demolish-{zone}.ndjson.gz", "wt", encoding="utf-8") as fh:
            for o in out:
                fh.write(json.dumps({"key": o["key"], "label": o.get("label", "unknown"), "p": o.get("pRoof")}, ensure_ascii=False, separators=(",", ":")) + "\n")
    c = Counter((o["group"], o.get("kind"), o.get("gone")) for o in out)
    print("키로 고른 건물의 판정", json.dumps({f"{a}|{b}|{g}": n for (a, b, g), n in sorted(c.items(), key=str)}, ensure_ascii=False))


def list_suspects(args, zone, items, polys, tiles, tr, final, load):
    """The roof probability of every shape of the zone, lowest first: the list to look at by eye. Nothing is removed automatically."""
    skip = set()
    for path in args.exclude:
        if str(path).endswith(".ndjson.gz"):
            with gzip.open(path, "rt", encoding="utf-8") as fh:
                skip |= {json.loads(l)["key"] for l in fh if l.strip()}
        else:
            spec = json.loads(Path(path).read_text(encoding="utf-8"))
            skip |= {d["key"] for d in spec.get("dl", [])} | set(spec.get("rem", {}))
    from shapely import STRtree
    ng, po = load("ngii-building", "B0010000"), osm_buildings(polys)
    pn = [Polygon(r["g"]).buffer(0) for r in ng if len(r.get("g") or []) >= 4]
    tn, to = STRtree(pn), STRtree(po)
    rows = []
    for k, it in enumerate(items):
        try:
            key = f"gis_buildings/{it['pnu'][:5]}{int(it['a0']):08d}0"
        except (TypeError, ValueError):
            continue
        if key in skip:
            continue
        m = crop_masks(it, tiles, tr)
        ft = feats(m[0], m[1]) if m else None
        if ft is None:
            continue
        rows.append((0.0, k, key, ft))
    final.n_jobs = 1
    prob = final.predict_proba(np.array([r[3] for r in rows], np.float32))[:, 1]
    rows = [(float(p), k, key, ft) for p, (_, k, key, ft) in zip(prob, rows)]
    rows.sort(key=lambda t: t[0])
    keep = rows[:args.suspects]
    d = R.factory_dir() / "sources" / "roofs"
    with gzip.open(d / f"{zone}-presence-suspects.ndjson.gz", "wt", encoding="utf-8") as fh:
        for p, k, key, ft in keep:
            it = items[k]
            fh.write(json.dumps({"key": key, "pnu": it["pnu"], "a0": it["a0"], "address": it["addr"], "center": [it["x"], it["y"]], "areaM2": round(polys[k].area, 1), "pRoof": round(p, 3),
                                 "kind": kind_of(p, ft), "ngii2024Cover": cover(polys[k], tn, pn), "osmCover": cover(polys[k], to, po), "ring": it["g"]},
                                ensure_ascii=False, separators=(",", ":")) + "\n")
    cut = keep[-1][0] if keep else None
    hist = Counter(round(p, 1) for p, *_ in rows)
    print(json.dumps({"judged": len(rows), "listed": len(keep), "excluded": len(skip), "probabilityOfLastListed": round(cut, 3) if cut is not None else None,
                      "countByProbabilityTenth": {str(k): n for k, n in sorted(hist.items())}}, ensure_ascii=False))


def construction(f):
    """Bare soil with clutter: tan soil pixels dominate and the texture is high, or saturated tarps show."""
    soil, tex, sat, green = f[NAMES.index("inSoil")], f[NAMES.index("inGrad")], f[NAMES.index("inSat")], f[NAMES.index("inGreen")]
    return bool((soil > .35 and tex > 7 and green < .25) or (sat > .38 and soil > .15 and tex > 9))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--zone", required=True)
    ap.add_argument("--sample", type=int, default=0)
    ap.add_argument("--suspects", type=int, default=0, help="judge every shape of the zone and write the N with the lowest roof probability (the list for looking by eye); needs a trained model")
    ap.add_argument("--exclude", nargs="*", default=[], help="JSON files with building keys not to list (facts' removed and undecided buildings: {dl, rem} or an .ndjson.gz of {key})")
    ap.add_argument("--load-model", action="store_true", help="use F/sources/roofs/<zone>-presence-model.pkl instead of training")
    ap.add_argument("--labels", help="ndjson of {key, label} (있음, 빈 땅, 공사장) judged by eye; they are added to the training examples (roof present or not)")
    ap.add_argument("--keys", help="a JSON file {dl: [{key, decision}], rem: {key: {reason}}} of building keys (gis_buildings/<id>) to judge; writes <zone>-presence-keys.ndjson.gz")
    ap.add_argument("--seed", type=int, default=11)
    args = ap.parse_args()
    zone = args.zone
    from pyproj import Transformer
    from shapely.geometry import Polygon
    from shapely import STRtree
    from sklearn.ensemble import RandomForestClassifier
    tr = Transformer.from_crs(5186, 4326, always_xy=True)
    led = ledger.fdir_ledger(zone)

    def load(src, part):
        for e in led["entries"]:
            if e["source"] == src and part in e["file"] and e.get("extract"):
                return list(ledger.read_data(zone, e["extract"]))
        return []
    vw, active, closed = load("vworld", ".shp"), load("register-title", "표제부"), load("closed-register", "OA-22432")
    act = {r["f"].get("대지위치", "").strip() for r in active if r["f"].get("주부속구분코드명") == "주건축물"}
    clo = {}
    for r in closed:
        f = r["f"]
        if f.get("주부속구분코드명") == "주건축물":
            clo.setdefault(f.get("대지위치", "").strip(), []).append(f.get("폐쇄말소일자") or "")
    per = Counter((b["f"].get("A2") or "").strip() for b in vw)
    items = []
    for i, b in enumerate(vw):
        g = b.get("g") or []
        f = b["f"]
        pnu, a4 = (f.get("A2") or "").strip(), (f.get("A4") or "").strip()
        if len(g) < 4 or not pnu:
            continue
        addr = ledger.jibun(pnu, a4)
        kind = "present" if addr in act and addr not in clo else "suspect" if addr in clo and addr not in act else "other"
        items.append({"i": i, "g": g, "pnu": pnu, "a0": f.get("A0"), "addr": addr, "set": kind, "closedAt": max(clo.get(addr, [""])) or None, "x": b.get("x"), "y": b.get("y")})
    polys = [Polygon(it["g"]).buffer(0) for it in items]
    tree = STRtree(polys)
    tiles = roofs.Tiles(R.factory_dir() / "sources" / "downloads" / "vworld-tiles" / zone)
    rnd = random.Random(args.seed)
    if args.suspects and args.load_model:
        import pickle
        with open(R.factory_dir() / "sources" / "roofs" / f"{zone}-presence-model.pkl", "rb") as fh:
            final = pickle.load(fh)["model"]
        list_suspects(args, zone, items, polys, tiles, tr, final, load)
        return
    X, y, grp, meta = [], [], [], []
    present = [k for k, it in enumerate(items) if it["set"] == "present" and 30 < polys[k].area < 1500]
    rnd.shuffle(present)
    for k in present[:9000]:
        it = items[k]
        m = crop_masks(it, tiles, tr)
        ft = feats(m[0], m[1]) if m else None
        if ft is None:
            continue
        X.append(ft); y.append(1); grp.append(it["pnu"]); meta.append(("pos", k))
        # the same shape moved onto ground no GIS shape touches
        poly = polys[k]
        for _ in range(8):
            ang, dist = rnd.uniform(0, 2 * math.pi), rnd.uniform(25, 70)
            dx, dy = dist * math.cos(ang), dist * math.sin(ang)
            moved = [[p[0] + dx, p[1] + dy] for p in it["g"]]
            mp = Polygon(moved).buffer(0)
            if not len(tree.query(mp, predicate="intersects")) and not len(tree.query(mp.buffer(4), predicate="intersects")):
                it2 = {"g": moved}
                m2 = crop_masks(it2, tiles, tr)
                f2 = feats(m2[0], m2[1]) if m2 else None
                if f2 is not None:
                    X.append(f2); y.append(0); grp.append(it["pnu"]); meta.append(("neg", k))
                break
    if args.labels:
        by_key = {}
        for k, it in enumerate(items):
            try:
                by_key[f"gis_buildings/{it['pnu'][:5]}{int(it['a0']):08d}0"] = k
            except (TypeError, ValueError):
                pass
        added = 0
        for line in open(args.labels, encoding="utf-8"):
            if not line.strip():
                continue
            lab = json.loads(line)
            k = by_key.get(lab["key"])
            if k is None:
                continue
            m = crop_masks(items[k], tiles, tr)
            ft = feats(m[0], m[1]) if m else None
            if ft is None:
                continue
            X.append(ft); y.append(1 if lab["label"] in ("있음", "roof") else 0); grp.append(items[k]["pnu"]); meta.append(("eye", k))
            added += 1
        print(f"눈 판정 {added}채를 학습 예시에 더했다")
    X, y = np.array(X, np.float32), np.array(y)
    pn = sorted(set(grp)); rnd.shuffle(pn)
    trn = set(pn[: len(pn) // 2])
    tri = [j for j, g in enumerate(grp) if g in trn]
    tei = [j for j, g in enumerate(grp) if g not in trn]
    clf = RandomForestClassifier(n_estimators=300, min_samples_leaf=3, class_weight="balanced_subsample", n_jobs=2, random_state=args.seed).fit(X[tri], y[tri])
    pt = clf.predict_proba(X[tei])[:, 1]
    yt = y[tei]
    pred = pt >= .6
    tp, fp, fn, tn = int(((pred) & (yt == 1)).sum()), int(((pred) & (yt == 0)).sum()), int(((~pred) & (yt == 1)).sum()), int(((~pred) & (yt == 0)).sum())
    final = RandomForestClassifier(n_estimators=300, min_samples_leaf=3, class_weight="balanced_subsample", n_jobs=2, random_state=args.seed).fit(X, y)
    import pickle
    (R.factory_dir() / "sources" / "roofs").mkdir(parents=True, exist_ok=True)
    with open(R.factory_dir() / "sources" / "roofs" / f"{zone}-presence-model.pkl", "wb") as fh:
        pickle.dump({"model": final, "features": NAMES}, fh)
    # the shapes checked by eye (F/sources/roofs/<zone>-presence-check.json, order of presence-sample/sample.json)
    checked = []
    chk = R.factory_dir() / "sources" / "roofs" / f"{zone}-presence-check.json"
    smp = R.factory_dir() / "sources" / "roofs" / "presence-sample" / "sample.json"
    if chk.exists() and smp.exists():
        eye = [r["eye"] for r in json.loads(chk.read_text(encoding="utf-8"))["rows"]]
        by_key = {(it["a0"], it["pnu"]): it for it in items}
        for e_, o in zip(eye, json.loads(smp.read_text(encoding="utf-8"))):
            m = crop_masks(by_key[(o["a0"], o["pnu"])], tiles, tr)
            ft = feats(m[0], m[1]) if m else None
            checked.append((e_, float(final.predict_proba(np.array([ft], np.float32))[0][1]) if ft else None))
        print("눈으로 본 표본의 지붕 확률", json.dumps([[e_, round(p_, 2) if p_ is not None else None] for e_, p_ in checked], ensure_ascii=False))
    if args.keys:
        judge_keys(args.keys, zone, items, polys, tiles, tr, final, led, load)
    # classify the suspects (and a control group of present shapes)
    out = []
    todo = [k for k, it in enumerate(items) if it["set"] == "suspect"]
    controls = rnd.sample([k for k in present], min(300, len(present)))
    for k in todo + controls:
        it = items[k]
        m = crop_masks(it, tiles, tr)
        ft = feats(m[0], m[1]) if m else None
        if ft is None:
            continue
        p = float(final.predict_proba(np.array([ft], np.float32))[0][1])
        ring_roof = ft[NAMES.index("ringRoofLike")]
        if p >= .6:
            kind = "있음"
        elif ring_roof > .55 and ft[NAMES.index("edgeRatio")] < 1.2:
            kind = "다른 건물"
        elif construction(ft):
            kind = "공사장"
        else:
            kind = "빈 땅"
        out.append({"a0": it["a0"], "pnu": it["pnu"], "address": it["addr"], "set": it["set"], "closedAt": it["closedAt"], "center": [it["x"], it["y"]], "kind": kind, "pRoof": round(p, 3)})
    d = R.factory_dir() / "sources" / "roofs"
    d.mkdir(parents=True, exist_ok=True)
    with gzip.open(d / f"{zone}-presence.ndjson.gz", "wt", encoding="utf-8") as fh:
        for o in out:
            fh.write(json.dumps(o, ensure_ascii=False, separators=(",", ":")) + "\n")
    by = Counter((o["set"], o["kind"]) for o in out)
    by_year = {}
    for o in out:
        if o["set"] == "suspect":
            y4 = (o["closedAt"] or "")[:4]
            by_year.setdefault(y4, Counter())[o["kind"]] += 1
    rep = {"zone": zone, "trainShapes": len(tri), "testShapes": len(tei), "test": {"truePositive": tp, "falsePositive": fp, "falseNegative": fn, "trueNegative": tn,
           "precisionRoof": round(tp / max(tp + fp, 1), 3), "recallRoof": round(tp / max(tp + fn, 1), 3), "accuracy": round((tp + tn) / max(len(tei), 1), 3)},
           "suspects": sum(1 for o in out if o["set"] == "suspect"), "kinds": {f"{a}|{b}": n for (a, b), n in sorted(by.items())},
           "suspectsByClosedYear": {k: dict(v) for k, v in sorted(by_year.items())}, "features": NAMES,
           "importance": {n: round(float(v), 3) for n, v in sorted(zip(NAMES, final.feature_importances_), key=lambda t: -t[1])[:8]}}
    (d / f"{zone}-presence.json").write_text(json.dumps(rep, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(rep, ensure_ascii=False, indent=1))
    if args.sample:
        sus = [o for o in out if o["set"] == "suspect"]
        rnd.shuffle(sus)
        sheets = d / "presence-sample"
        sheets.mkdir(exist_ok=True)
        pick = sus[: args.sample]
        tmap = {(items[k]["a0"], items[k]["pnu"]): k for k in range(len(items))}
        for n, o in enumerate(pick):
            it = items[tmap[(o["a0"], o["pnu"])]]
            m = crop_masks(it, tiles, tr, pad=24)
            img = Image.fromarray(m[0]).convert("RGB")
            dr = ImageDraw.Draw(img)
            px, py = roofs.to_pixels(it["g"], tr)
            x0, y0 = m[2]
            dr.polygon([(float(a - x0), float(b - y0)) for a, b in zip(px, py)], outline=(255, 255, 0))
            w = 300
            img = img.resize((w, int(w * img.height / img.width))) if img.width > w else img
            img.save(sheets / f"{n:02d}.png")
        json.dump(pick, open(sheets / "sample.json", "w"), ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
