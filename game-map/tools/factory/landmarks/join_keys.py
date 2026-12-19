"""명소 명단의 건물키를 대조표의 건물키로 잇는다.

명단의 gis_buildings 번호는 끝의 0이 빠지고 앞에 0이 하나 더 붙은 꼴이 섞여 있어(…000023235 대 …000232350) 대조표와 이어지지 않았고,
이어지지 않은 명소는 일반 건물 규칙으로 만들어졌다. 번호를 바로잡고 명소 좌표와의 거리로 확인한다. 번호로 안 되면 좌표를 품은 건물, 그다음 가장 가까운 건물이다.
구역의 줄은 명단(roster.json)에서 새로 읽는다(export_list.rows). 여기서 번호를 못 이은 명소는 instances.mjs가 이름과 용도로 정한다.
  python join_keys.py --zone cheongnyangni [--write]   (실행기의 "명소 번호 잇기" 단계가 부른다)
"""
import argparse, collections, fcntl, glob, gzip, json, math, os, re
from pathlib import Path
from pyproj import Transformer

p = argparse.ArgumentParser(); p.add_argument("--zone", required=True); p.add_argument("--write", action="store_true"); a = p.parse_args()
CACHE = Path(os.environ.get("LQ_FACTORY_CACHE") or os.environ.get("FACTORY_CACHE") or Path(__file__).resolve().parents[3] / ".terrain-cache")
F = CACHE / "seoul" / "factory"
path = F / "landmarks" / "list.json"; raw = json.loads(path.read_text()); items = raw if isinstance(raw, list) else raw.get("landmarks") or raw.get("items") or list(raw.values())
import export_list
# 지도에 있는 구역은 자리로 명소를 고른다(zone-items.mjs와 같다): 명단의 구역 이름은 지도의 구역과 다른 곳을 가리킬 때가 있다.
from common import tile_of
MAP = Path(__file__).resolve().parents[3] / "geodata" / "cities" / "seoul" / "zone-tiles.json"
zones = json.loads(MAP.read_text()) if MAP.is_file() else {}
held = {t for tiles in zones.values() for t in tiles}
def in_zone(i):
    t = "%d_%d" % tile_of(i["lon"], i["lat"]) if i.get("lat") and i.get("lon") else None
    return t in zones.get(a.zone, []) if t in held else i["zone"] == a.zone
fresh = {i["id"]: i for i in export_list.rows() if in_zone(i)}
items[:] = [fresh.get(i["id"], i) for i in items] + [i for key, i in fresh.items() if key not in {x["id"] for x in items}]
mine = [i for i in items if i["id"] in fresh and i.get("kind") in ("building", "gate")]
to = Transformer.from_crs(4326, 5186, always_xy=True); spot = {i["id"]: to.transform(i["lon"], i["lat"]) if i.get("lat") and i.get("lon") else None for i in mine}
tiles = {f"{math.floor((x - 210240) / 960) + dx}_{math.floor((551040 - y) / 960) + dy}" for x, y in filter(None, spot.values()) for dx in (-1, 0, 1) for dy in (-1, 0, 1)}
rows = {}
for t in tiles:
    f = F / "facts" / f"{t}.json.gz"
    if not f.is_file(): continue
    tx, ty = map(int, t.split("_")); ox, oy = 210240 + tx * 960 + 480, 551040 - ty * 960 - 480
    for key, b in json.load(gzip.open(f))["buildings"].items():
        ring = (b.get("x") or {}).get("ring") or []
        if ring: rows[key] = [[(ox + x, oy - z) for x, z in r] for r in ring]
grid = collections.defaultdict(list)
for key, rings in rows.items():
    xs = [x for r in rings for x, _ in r]; ys = [y for r in rings for _, y in r]
    for gx in range(int(min(xs) // 50), int(max(xs) // 50) + 1):
        for gy in range(int(min(ys) // 50), int(max(ys) // 50) + 1): grid[gx, gy].append(key)


def inside(pt, ring):
    x, y = pt; hit = False
    for (x1, y1), (x2, y2) in zip(ring, ring[1:]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1: hit = not hit
    return hit


def away(pt, key):
    best = 1e9
    for ring in rows[key]:
        if inside(pt, ring): return 0.0
        for (x1, y1), (x2, y2) in zip(ring, ring[1:]):
            dx, dy = x2 - x1, y2 - y1; t = max(0, min(1, ((pt[0] - x1) * dx + (pt[1] - y1) * dy) / ((dx * dx + dy * dy) or 1)))
            best = min(best, math.hypot(pt[0] - x1 - t * dx, pt[1] - y1 - t * dy))
    return best


how, lost, far = collections.Counter(), [], []
for i in mine:
    pt, found, via = spot[i["id"]], [], None
    for key in i["keys"]:
        # 틀린 꼴의 번호가 다른 건물의 번호와 같을 때가 있다(경희의료원 …000023350은 다른 동의 식당). 두 꼴을 다 보고 명소 가까이에 있는 쪽을 쓴다.
        m = re.fullmatch(r"gis_buildings/(\d{5})0(\d{8})", key)
        for k in (key, m and f"gis_buildings/{m[1]}{m[2]}0"):
            if k in rows and (pt is None or away(pt, k) <= 120): found.append(k); break
    if found:
        via = "번호"
        if pt: found.sort(key=lambda k: away(pt, k))
    elif pt:
        near = sorted({k for gx in range(-1, 2) for gy in range(-1, 2) for k in grid[int(pt[0] // 50) + gx, int(pt[1] // 50) + gy]}, key=lambda k: away(pt, k))
        if near and away(pt, near[0]) <= 25: found, via = near[:1], "좌표 안" if away(pt, near[0]) == 0 else "가장 가까운 건물"
    if not found: lost.append(i); continue
    how[via] += 1; i["keys"] = list(dict.fromkeys(found + [k for k in i["keys"] if not k.startswith("gis_buildings/") or k in rows])); i["joined"] = via
print(json.dumps({"명소": len(mine), "이음": sum(how.values()), **how, "못 이음": [x["name"] for x in lost]}, ensure_ascii=False))
if a.write:
    # 여러 구역이 나란히 잇는다: 잠그고 다시 읽어 제 구역의 줄만 바꾼다.
    with open(path.with_suffix(".lock"), "w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        now = json.loads(path.read_text()); rows_now = now if isinstance(now, list) else now["items"]; ours = {i["id"]: i for i in items if i["id"] in fresh}
        rows_now[:] = [ours.pop(i["id"], i) for i in rows_now] + list(ours.values())
        tmp = path.with_suffix(f".{os.getpid()}.tmp"); tmp.write_text(json.dumps(now, ensure_ascii=False)); tmp.replace(path)
