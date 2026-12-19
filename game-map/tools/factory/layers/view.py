"""Plots a tile (base layers from a tiles folder) with raw overlays, to compare sources by eye.
Usage: view.py <tiles folder> <tile id> <out.png> [raw name ...]"""
import glob, gzip, json, sys
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
from shapely.geometry import Polygon, LineString
from common import read_raw, tile_box, to_local, tile_center


def layer(folder, tile, name):
    f = glob.glob(f"{folder}/{tile}/{name}-*.json*")[0]
    opener = gzip.open if f.endswith(".gz") else open
    return json.load(opener(f, "rt"))["data"]


def ring(ax, rings, **kw):
    for r in rings:
        xs, ys = zip(*r); ax.fill(xs, [-y for y in ys], **kw)


def main():
    folder, tile, out, *raws = sys.argv[1:]
    fig, ax = plt.subplots(figsize=(14, 14))
    s, m, st, v = (layer(folder, tile, n) for n in ("surface", "mobility", "street", "structures"))
    for b in v["buildings"]: ring(ax, [b["ring"]], fc="#ddd", ec="#bbb", lw=.3)
    for g in s["green"]: ring(ax, [g["ring"]], fc="#cfe8c0", ec="none")
    for w in s["water"]: ring(ax, [w["ring"]], fc="#9cf", ec="#37a", lw=.5, alpha=.8)
    for w in s["riverZone"]: ring(ax, [w["ring"]], fc="none", ec="#ff0080", lw=1.5)
    for r in m["roads"]: ring(ax, [r["ring"]], fc="#999", ec="none", alpha=.5)
    for r in m["bikePaths"]: ring(ax, [r["ring"]], fc="#f90", ec="none")
    for r in st["roadSurfaces"]: ring(ax, [r["ring"]], fc="#fc9", ec="none", alpha=.5)
    for f in st["fences"]:
        xs, ys = zip(*f["path"]); ax.plot(xs, [-y for y in ys], lw=1.2, color={"fence": "#c00", "garden_wall": "#a60", "retaining_wall": "#640", "median": "#06c"}.get(f["role"], "#000"))
    colors = ["#e0f", "#0a0", "#f50", "#00f", "#0cc", "#990", "#808"]
    for i, name in enumerate(raws):
        for _, g, p in read_raw(name):
            l = to_local(g, tile)
            for part in getattr(l, "geoms", [l]):
                c = colors[i % len(colors)]
                if part.geom_type == "Polygon":
                    xs, ys = zip(*part.exterior.coords); ax.plot(xs, [-y for y in ys], color=c, lw=1, ls="--")
                elif part.geom_type == "LineString":
                    xs, ys = zip(*part.coords); ax.plot(xs, [-y for y in ys], color=c, lw=1, ls="--")
                elif part.geom_type == "Point":
                    ax.plot(part.x, -part.y, ".", color=c, ms=4)
    ax.set_xlim(-480, 480); ax.set_ylim(-480, 480); ax.set_aspect("equal"); ax.set_title(f"{tile} {raws}")
    plt.tight_layout(); plt.savefig(out, dpi=70)


main()
