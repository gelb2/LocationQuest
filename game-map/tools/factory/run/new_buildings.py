"""지도에 없는 새 건물을 찾아 new-buildings.json에 넣을 줄을 고른다. 정본: design/TERRAIN-DATA-CANON.md

  FACTORY_FACTS_OUT=<대조표 폴더> python run/new_buildings.py <조각 폴더> <결과 json> [--floors 15 999] [--only 키,키] [--standing 모형이 선 건물 {번호: 부품 모형의 높이, 전용 모형이면 null} json] [--keep 후보 파일]

수치지도와 OSM의 원래 윤곽을 지도에 선 건물과 견준다. 두 자료의 같은 건물은 하나로 합친다. 윤곽이 놓인 필지를 지적도에서 찾고 그 필지의 건축물대장 줄(동 이름, 건축면적, 층수)을 잇는다.
층수와 높이는 대장, OSM, 수치지도 순서로 쓴다. 결과는 {add: 세울 줄, raise: 윤곽은 같고 층수와 높이만 고칠 줄, held: 고르지 않은 것과 이유}다. 파일을 고치지 않는다."""
import argparse
import collections
import gzip
import json
import math
import re
import sys
from concurrent.futures import ProcessPoolExecutor
from functools import lru_cache
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import Polygon
from shapely.ops import unary_union
from shapely.strtree import STRtree

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from facts import parcels, shards, storey  # noqa: E402
from facts.register import Register  # noqa: E402

FOOT = 1.14          # 외벽 윤곽 넓이 ÷ 건축면적(facts/replaced.py와 같은 값)
LOW = .6             # 지도에 선 층수가 새 건물의 이 몫보다 낮으면 옛 건물이다
SAME = .5            # 두 윤곽의 겹침(교집합 ÷ 합집합)이 이보다 크면 같은 건물이다
THIN = .45           # 대장 연면적이 윤곽 넓이 × 층수의 이 몫보다 작으면 윤곽 전체가 그 층수로 선 건물이 아니다(낮은 기단 위의 탑, 다른 동의 줄)
INSET, SPOT = 1.5, 4  # 벽에서 1.5m 안쪽이 4㎡ 넘게 닿으면 겹친 것이다. 그보다 작으면 자료마다 다른 윤곽 오차다(new_buildings_check.py와 같은 값)
FULL = .8, 1.2       # 지금 선 도형의 값만 올릴 때는 연면적이 윤곽 넓이 × 층수와 맞아야 한다
TOWER = 15  # 이 층수부터 고층
WAITS = .3           # 옛 도형의 이 몫 넘게 지금 다른 건물이 서 있으면 그 자리는 그 건물을 기다린다
SKIP = {"roof", "no", "construction", "demolished", "carport", "canopy"}
DRIVEN = {"motorway", "trunk", "primary", "secondary", "tertiary", "unclassified", "residential", "living_street", "motorway_link", "trunk_link", "primary_link", "secondary_link", "tertiary_link", "service", "track"}
ROLES = (("공동주택", "apartments"), ("아파트", "apartments"), ("교육", "school"), ("종교", "religious"), ("의료", "hospital"), ("숙박", "hotel"), ("업무", "office"), ("판매", "commercial"), ("근린생활", "commercial"))


def poly(outer, holes=()):
    if len(outer) < 4:
        return Polygon()
    shape = Polygon(outer, [h for h in holes if len(h) > 3])
    return shape if shape.is_valid else shape.buffer(0)


def number(text):
    found = re.match(r"\s*[\d.]+", str(text or ""))
    return float(found.group()) if found and found.group().strip(" .") else None


class Tiles:
    def __init__(self, folder):
        self.folder, self.index = Path(folder), json.loads((Path(folder) / "index.json").read_text())
        self.g = self.index["grid"]

    def middle(self, tile):
        c, r = map(int, tile.split("_"))
        return self.g["west"] + (c + .5) * self.g["size"], self.g["north"] - (r + .5) * self.g["size"]

    def layer(self, tile, name):
        entry = self.index["tiles"].get(tile, {}).get("layers", {}).get(name)
        if not entry:
            return {}
        path = self.folder / tile / f"{name}-{entry[0][:12]}.json"
        return json.loads(path.read_bytes() if path.exists() else gzip.open(str(path) + ".gz").read())["data"]

    def buildings(self, tile):
        ox, oy = self.middle(tile)
        out = lambda ring: [(ox + x, oy - z) for x, z in ring]
        return [(b, tile, poly(out(b["ring"]), [out(h) for h in b.get("holes") or []])) for b in self.layer(tile, "structures").get("buildings", [])]

    def around(self, tile):
        c, r = map(int, tile.split("_"))
        return [f"{c + i}_{r + j}" for i in (-1, 0, 1) for j in (-1, 0, 1)]


@lru_cache(maxsize=1)
def book_of(folder):
    return Tiles(folder)


@lru_cache(maxsize=36)
def standing_in(folder, tile):
    """한 조각의 지도 건물. 이웃 조각을 볼 때 다시 읽지 않게 기억한다."""
    return book_of(folder).buildings(tile)


@lru_cache(maxsize=36)
def surveyed(tile):
    """수치지도와 OSM의 건물 윤곽. 층수가 적힌 지상 건물만."""
    at, out, seen = tuple(map(int, tile.split("_"))), [], set()
    for n in shards.read("ngii", at):
        key = "ngii/" + (n["a"]["UFID"] or f"row{n['row']}")
        if key not in seen:
            seen.add(key)
            out.append(dict(key=key, g=unary_union([poly(*p) for p in n["p"]]), floors=n["a"]["NMLY"] or 0, tall=None, name=n["a"]["ANNO"] or n["a"]["NAME"], use=None, year=None))
    for o in shards.read("osm-buildings", at):
        t = o["t"]
        if o["id"] in seen or t.get("building") in SKIP or t.get("location") == "underground":
            continue
        seen.add(o["id"])
        year = number(t.get("start_date"))
        out.append(dict(key=o["id"], g=unary_union([poly(*p) for p in o["p"]]), floors=int(number(t.get("building:levels")) or 0), tall=number(t.get("height")), name=t.get("name:ko") or t.get("name"), use=t.get("building"), year=int(year) if year and 1900 < year < 2030 else None))
    return [q for q in out if not q["g"].is_empty and q["g"].area > 1]


def iou(a, b):
    cut = a.intersection(b).area
    return cut / (a.area + b.area - cut) if cut else 0


def floors_of(b):
    return max(b.get("floors") or 0, (b.get("heightM") or 0) / 3.3)


def candidates(job):
    """한 조각에서 지도에 없거나 낮게 선 건물을 고르고, 둘레의 지도 도형마다 수치지도·OSM에 남아 있는지 적는다."""
    folder, tile, smallest = job
    tiles = book_of(folder)
    x, y = tiles.middle(tile)
    half = tiles.g["size"] / 2
    survey = surveyed(tile)
    stand = [row for near in tiles.around(tile) for row in standing_in(folder, near)]
    tree, seen_tree = STRtree([s for *_, s in stand]), STRtree([q["g"] for q in survey])
    # 둘레의 지도 도형은 조각 경계를 넘는다. 그것이 지금도 있는지는 이웃 조각의 수치지도와 OSM까지 보고 정한다.
    wide = list({q["key"]: q for near in tiles.around(tile) for q in surveyed(near)}.values())
    wide_tree = STRtree([q["g"] for q in wide])
    # 같은 건물 합치기: 작은 쪽의 60% 넘게 겹치면 하나다. 수치지도 윤곽을 앞세운다.
    group = list(range(len(survey)))

    def root(i):
        while group[i] != i:
            i = group[i]
        return i
    for i, q in enumerate(survey):
        for j in seen_tree.query(q["g"], predicate="intersects"):
            if j > i and q["key"][:4] != survey[j]["key"][:4] and iou(q["g"], survey[j]["g"]) > .4:
                group[root(j)] = root(i)
    sets = collections.defaultdict(list)
    for i, q in enumerate(survey):
        sets[root(i)].append(q)
    out = []
    for members in sets.values():
        members.sort(key=lambda q: (not q["key"].startswith("ngii"), -q["g"].area))
        first = members[0]
        g, point = first["g"], first["g"].representative_point()
        if g.area < smallest or not (x - half <= point.x < x + half and y - half < point.y <= y + half):
            continue
        over = []
        for i in tree.query(g, predicate="intersects"):
            b, home, s = stand[i]
            cut = s.intersection(g).area
            if cut > .02 * g.area or cut > .5 * s.area > .5:
                over.append((b, home, s, cut))
        cover, best = sum(c for *_, c in over) / g.area, max((iou(s, g) for _, _, s, _ in over), default=0)
        top = max((floors_of(b) for b, _, s, c in over if c >= .25 * g.area or (c >= .5 * s.area and c >= .1 * g.area)), default=0)
        said = max([q["floors"] for q in members] + [round((q["tall"] or 0) / 3.3) for q in members])
        if best >= SAME and top >= .95 * said and said:
            continue
        # 1·2층은 고층 단지에 딸린 상가와 부속 건물만 본다. 새 고층과 같은 필지인지는 고를 때 가른다.
        if 0 < said < 3 and not any(wide[i]["floors"] >= TOWER for i in wide_tree.query(g.buffer(300))):
            continue
        near, mine = [], {q["key"] for q in members}
        for i in tree.query(g.buffer(120)):
            b, home, s = stand[i]
            if s.area < .5:
                continue
            others = [wide[j] for j in wide_tree.query(s, predicate="intersects") if wide[j]["key"] not in mine]
            inside, same = s.intersection(g).area / s.area, max((iou(s, q["g"]) for q in others), default=0)
            seen = min(1, unary_union([q["g"] for q in others]).intersection(s).area / s.area) if others else 0
            if inside < .01 and (same >= SAME or seen >= .6):
                continue  # 새 건물과 만나지 않고 지금도 서 있는 이웃
            near.append(dict(key=b["sourceId"], tile=home, name=b.get("name"), floors=b.get("floors"), heightM=b.get("heightM"), year=b.get("year"), g=s.wkb_hex, inside=round(inside, 3),
                             far=round(s.distance(g), 1), same=round(same, 2), seen=round(seen, 2)))
        out.append(dict(key=first["key"], tile=tile, all=[q["key"] for q in members], g=g.wkb_hex, area=round(g.area, 1), said=said, ngii=max((q["floors"] for q in members if q["key"].startswith("ngii")), default=0),
                        osm=max((q["floors"] for q in members if q["key"].startswith("osm")), default=0), tall=next((q["tall"] for q in members if q["tall"]), None), year=next((q["year"] for q in members if q["year"]), None),
                        names=[q["name"] for q in members if q["name"]], use=next((q["use"] for q in members if q["use"]), None), cover=round(cover, 2), best=round(best, 2), top=round(top, 1), near=near))
    return out


def one_each(found):
    """OSM 윤곽이 수치지도 건물과 작은 쪽의 절반 넘게 겹치면 같은 건물이다. 수치지도 윤곽을 남기고 이름과 층수를 옮긴다.
    절반이 안 되어도 벽 안쪽이 닿으면 같은 단지를 어긋나게 그린 것이므로 OSM 윤곽을 뺀다."""
    shapes, ngii = [shapely.from_wkb(q["g"]) for q in found], [q["key"].startswith("ngii") for q in found]
    tree, gone = STRtree(shapes), set()
    for i, q in enumerate(found):
        if ngii[i]:
            continue
        met = [(shapes[j].intersection(shapes[i]).area, j) for j in tree.query(shapes[i], predicate="intersects") if ngii[j]]
        # 수치지도에 1·2층만 적힌 자리에 OSM이 더 높은 건물을 그렸으면 다시 짓기 전의 윤곽이다. 낮은 쪽을 뺀다.
        low = {j for _, j in met if found[j]["said"] < 3 <= q["said"] and shapes[j].intersection(shapes[i].buffer(-INSET)).area > SPOT}
        gone |= low
        met = [(cut, j) for cut, j in met if j not in low]
        if any(shapes[j].intersection(shapes[i].buffer(-INSET)).area > SPOT for _, j in met):
            gone.add(i)
        met = [(cut, j) for cut, j in met if cut > .5 * min(shapes[i].area, shapes[j].area)]
        if met:
            gone.add(i)
            twin = found[max(met)[1]]
            if len(met) == 1:
                twin["all"], twin["names"] = twin["all"] + q["all"], twin["names"] + q["names"]
                twin["osm"], twin["year"], twin["tall"], twin["use"] = twin["osm"] or q["osm"], twin["year"] or q["year"], twin["tall"] or q["tall"], twin["use"] or q["use"]
    return [q for i, q in enumerate(found) if i not in gone]


def filled(row, area, floors):
    """대장의 연면적 ÷ 윤곽 넓이 × 지상과 지하 층수. 연면적이 없으면 None."""
    return row["total"] / (area * (floors + (row["basement"] or 0))) if row and row["total"] else None


def parcel_book(boxes):
    """건물 자리와 만나는 필지의 (번호, 도형) 목록."""
    book, project = parcels.book(), parcels.coordinates()
    back = lambda x, y: project.transform(x, y, direction="INVERSE")
    corners = [[back(b[i], b[j]) for i in (0, 2) for j in (1, 3)] for b in boxes]
    tree = STRtree([shapely.box(min(p[0] for p in c) - 2, min(p[1] for p in c) - 2, max(p[0] for p in c) + 2, max(p[1] for p in c) + 2) for c in corners])
    rows = [(row, box) for row in range(len(book)) for box in [book.bbox(row)[1]] if box]
    hit = np.unique(tree.query(shapely.box(*np.array([box for _, box in rows]).T))[0])
    out = []
    for row in (rows[i][0] for i in hit):
        for outer, holes in parcels.polygons(book.shape(row)[2]):
            out.append((book.record(row, ("PNU",))["PNU"].strip(), poly(list(zip(*project.transform(outer[:, 0], outer[:, 1]))), [list(zip(*project.transform(h[:, 0], h[:, 1]))) for h in holes])))
    return out


def dong(text):
    found = re.search(r"(\d+)\s*동(?:$|\D)", str(text or ""))
    return found.group(1) if found else None


def match(q, rows, shape_area):
    """필지의 대장 줄 가운데 이 건물의 줄. 동 이름이 같거나, 건축면적과 층수가 가장 가까운 것."""
    mine, best = {dong(name) for name in q["names"]} - {None}, None
    for row in rows:
        if not row["floors"] or row["role"] == "부속건축물" and shape_area > 400 and not mine:
            continue
        named = bool(mine and dong(row["block"] or row["name"]) in mine)
        foot = abs(math.log(row["footprint"] * FOOT / shape_area)) if row["footprint"] else .7
        tall = abs(math.log(row["floors"] / q["said"])) if q["said"] else .5
        cost = foot * .6 + tall - (1 if named else 0)
        if (named and foot < 1.2) or (foot < .7 and tall < .45):
            if best is None or cost < best[0]:
                best = (cost, row)
    return best and best[1]


def label(row, q):
    """건물 이름: 대장의 이름과 동. 대장에 없으면 자료의 이름 하나. 공사 이름과 지번은 이름이 아니다."""
    single = [n for n in q["names"] if "," not in n and "예정" not in n and "공사" not in n]
    if row and not re.search(r"신축|공사|번지|근린생활시설|주건축물|\d+-\d+|^[\W\d]*$", row["name"] or row["complex"] or ""):
        name, block = (row["name"] or row["complex"] or "").strip(), (row["block"] or "").strip()
        if name and block and block not in name and "건축물" not in block and re.fullmatch(r"[\w\s-]{1,12}동", block):
            return f"{name} {block}"
        korean = next((n for n in single if re.search("[가-힣]", n)), None)
        if name:
            return name if re.search("[가-힣]", name) or not korean else korean
    return single[0] if single else None


def registered(b, rows, year):
    """새 건물보다 먼저 승인한 건물이 대장에 같은 해, 같은 층수, 비슷한 바닥으로 남아 있는가. 헐린 건물은 대장에서 지워진다."""
    area = shapely.from_wkb(b["g"]).area
    for r in rows:
        approved = str(r["approved"] or "")[:4]
        if b["year"] and approved == str(b["year"]) and year and b["year"] < year - 1 and r["floors"] and abs(r["floors"] - (b["floors"] or 1)) <= 1 and r["footprint"] and abs(math.log(r["footprint"] / area)) < .3:
            return True
    return False


def kin(a, b):
    """두 이름이 같은 단지를 말하는지. 빈칸을 빼고 앞 네 글자 넘게 같거나 짧은 쪽이 통째로 들어 있으면 같다. "101동"처럼 동 번호뿐인 이름은 말해 주는 것이 없다."""
    a, b = ("".join(re.sub(r"(제?\d+동|아파트|\(.*?\)|\s)", "", n or "")) for n in (a, b))
    return min(len(a), len(b)) >= 3 and (a in b or b in a or a[:4] == b[:4] and len(a) > 3)


def cleared(q, gone):
    """옆 동이 뺀 옛 도형을 둘레에서 지우고, 이 자리에 선 건물을 다시 잰다. 지울 것이 없으면 None."""
    near = [b for b in q["near"] if b["key"] not in gone]
    if len(near) == len(q["near"]):
        return None
    g = shapely.from_wkb(q["g"])
    over = [(b, s, s.intersection(g).area) for b in near for s in [shapely.from_wkb(b["g"])]]
    over = [(b, s, cut) for b, s, cut in over if cut > .02 * g.area or cut > .5 * s.area > .5]
    return {**q, "near": near, "cover": round(sum(cut for *_, cut in over) / g.area, 2), "best": round(max((iou(s, g) for _, s, _ in over), default=0), 2),
            "top": round(max((floors_of(b) for b, s, cut in over if cut >= .25 * g.area or (cut >= .5 * s.area and cut >= .1 * g.area)), default=0), 1)}


def replaced(q, g, tall, year, yard, standing, rows=()):
    """새 건물이 서면 뺄 옛 도형, 남는 도형과 겹치는 넓이, 벽 안쪽이 남는 도형과 닿는지. `yard`는 새 건물이 선 필지, `rows`는 그 필지의 대장이다."""
    gone, clash, inner = [], 0, g.buffer(-INSET)
    fixed = {b["key"] for b in q["near"] if b["key"] in standing and standing[b["key"]] is None or registered(b, rows, year)}
    for b in q["near"]:
        s = shapely.from_wkb(b["g"])
        still = b["same"] >= SAME or b["seen"] >= .6
        newer = b["year"] and year and b["year"] >= year
        home = yard.intersection(s).area / s.area if b["inside"] < .5 else 1
        shifted = b["same"] < .3 and b["far"] < 30 and .7 < (b["heightM"] or 0) / tall < 1.4 and .6 < s.area / q["area"] < 1.6 and q["cover"] < .3
        # 새 건물과 닿지 않고 지금 자료에 다른 건물이 선 자리는, 그 건물을 세울 때까지 옛 도형을 둔다. 빼면 빈 땅이 된다.
        waits = b["seen"] >= WAITS and s.intersection(inner).area <= SPOT
        # 층수도 높이도 없는 OSM 윤곽은 공사 중에 그려 둔 같은 건물이다. 자료에 남아 있어도 새 건물이 대신한다.
        blank = b["key"].startswith("osm/") and not b["floors"] and s.intersection(inner).area > SPOT
        if blank:
            gone.append(b)
        elif b["key"] in fixed or waits:
            clash += b["inside"] * s.area
        elif b["inside"] >= .5 and not (still and b["inside"] < .8) or not still and (home >= .7 or b["inside"] >= .2) and not newer or shifted and home >= .5:
            gone.append(b)
        else:
            clash += b["inside"] * s.area
    # 새 건물의 벽 안쪽에 남는 도형이 닿으면 안 된다. 제 윤곽이 수치지도에 없는 옛 도형은 빼고, 수치지도에 있거나 새 건물만큼 높은 이웃이면 세우지 않는다.
    touched = False
    for b in q["near"]:
        s = shapely.from_wkb(b["g"])
        if b in gone or s.intersection(inner).area <= SPOT:
            continue
        if b["same"] < .3 and b["key"] not in fixed and ((b["heightM"] or 0) < LOW * tall or b["inside"] >= .3) and not (b["year"] and year and b["year"] >= year):
            gone.append(b)
        else:
            touched = True
    return gone, clash, touched


def main():
    ask = argparse.ArgumentParser()
    ask.add_argument("tiles")
    ask.add_argument("out")
    ask.add_argument("--floors", nargs=2, type=int, default=[4, 999])
    ask.add_argument("--area", type=float, default=100)
    ask.add_argument("--company", action="store_true", help="고른 건물과 같은 필지의 낮은 동과 상가도 함께 고른다")
    ask.add_argument("--only")
    ask.add_argument("--in", dest="within")
    ask.add_argument("--standing")
    ask.add_argument("--keep", help="후보를 적어 두었다가 규칙만 바꿔 다시 고를 때 읽는 파일")
    ask.add_argument("--list", dest="listed", help="고른 것을 더할 new-buildings.json. 이미 적힌 건물은 그대로 둔다")
    ask.add_argument("--jobs", type=int, default=3)
    a = ask.parse_args()
    tiles, only = Tiles(a.tiles), set(a.only.split(",")) if a.only else None
    standing = json.loads(Path(a.standing).read_text()) if a.standing else {}
    ids = a.within.split(",") if a.within else sorted(tiles.index["tiles"], key=lambda t: tuple(map(int, t.split("_"))))
    kept = Path(a.keep) if a.keep else None
    if kept and kept.is_file():
        found = json.loads(kept.read_text())
    else:
        with ProcessPoolExecutor(a.jobs) as pool:
            found = []
            for done, part in enumerate(pool.map(candidates, [(a.tiles, t, a.area) for t in ids], chunksize=12), 1):
                found += part
                if done % 60 == 0:
                    print(done, "조각", len(found), flush=True)
        if kept:
            kept.write_text(json.dumps(found, ensure_ascii=False))
    found = one_each(found)
    print("후보", len(found), flush=True)
    land = parcel_book([shapely.from_wkb(q["g"]).bounds for q in found])
    lots, register, table = STRtree([p for _, p in land]), Register(), storey.load()
    print("필지", len(land), flush=True)
    for q in found:
        g = shapely.from_wkb(q["g"])
        hits = sorted(((land[i][1].intersection(g).area, i) for i in lots.query(g, predicate="intersects")), reverse=True)
        q["pnu"] = land[hits[0][1]][0] if hits else None
        q["lots"] = [i for area, i in hits if area > .1 * g.area or area > .5 * land[i][1].area]
    used, rows_of = set(), {}
    # 큰 건물부터 대장 줄을 하나씩 가진다.
    for q in sorted(found, key=lambda q: -(q["said"] or 1) * q["area"]):
        rows = []
        for pnu in dict.fromkeys(land[i][0] for i in q["lots"]):
            rows_of.setdefault(pnu, register.parcel(pnu))
            rows += [r for r in rows_of[pnu] if r["serial"] not in used]
        q["row"] = match(q, rows, q["area"])
        if q["row"]:
            used.add(q["row"]["serial"])
        elif q["ngii"] >= 15:
            # 대장이 한 기단 위의 여러 동을 한 줄로 적은 고층(현대자동차 본사): 층수가 수치지도와 같고 건축면적이 이 윤곽을 담는 그 필지의 가장 높은 줄.
            tops = [r for pnu in dict.fromkeys(land[i][0] for i in q["lots"]) for r in rows_of[pnu] if r["floors"]]
            tallest = max(tops, key=lambda r: r["floors"], default=None)
            if tallest and tallest["floors"] == q["ngii"] and (tallest["footprint"] or 0) > q["area"]:
                q["row"] = tallest
    add, up, held, lanes = [], [], {}, {}
    razed, yards = set(), {}  # 지금까지 뺀 옛 도형과 새 고층이 선 필지(그 고층의 이름들)

    def turns():
        yield from found
        if a.company:
            yield from [q for q in found if q["key"] not in done and set(q["lots"]) & yards.keys()]
        # 두 동이 옛 건물 하나의 자리에 서면 먼저 고른 동이 그 건물을 뺀다. 빠졌던 동을 빈 자리에서 다시 본다.
        while True:
            again = [r for q in found if q["key"] in held and held[q["key"]]["why"] in ("비슷한 층수의 건물이 이미 섬", "남는 건물과 겹침") and (q["key"], len(razed)) not in seen for r in [cleared(q, razed)] if r]
            seen.update((q["key"], len(razed)) for q in again)
            if not again:
                return
            yield from again
    done, seen = set(), set()
    for q in turns():
        row, g = q["row"], shapely.from_wkb(q["g"])
        floors = int(row["floors"]) if row else q["osm"] or q["ngii"]
        approved = str(row["approved"] or "") if row else ""
        year = int(approved[:4]) if approved[:4].isdigit() and int(approved[:4]) > 1900 else q["year"]
        info = dict(key=q["key"], tile=q["tile"], name=label(row, q), floors=floors, ngii=q["ngii"], osm=q["osm"], area=round(q["area"]), year=year, cover=q["cover"], best=q["best"], top=q["top"], serial=row["serial"] if row else None, pnu=q["pnu"])
        if only and not only & set(q["all"]):
            continue
        if not a.floors[0] <= floors <= a.floors[1] and not (a.company and floors < a.floors[0] and set(q["lots"]) & yards.keys()):
            continue
        done.add(q["key"])
        held.pop(q["key"], None)

        def hold(why):
            held[q["key"]] = {**info, "why": why}
        if any(b["key"] in standing and standing[b["key"]] is None and b["inside"] > .1 for b in q["near"]):
            hold("전용 모형이 섬")
            continue
        # 대장이 상가와 경비실을 빠뜨린 단지가 있다. 새 고층과 같은 필지에 있고 수치지도에 같은 단지 이름이 적힌 낮은 건물은 수치지도만으로 세운다.
        akin = floors < a.floors[0] and any(kin(n, m) for n in q["names"] for lot in q["lots"] for m in yards.get(lot, ()))
        if not row and not q["osm"] and not akin:
            hold("대장에 없고 수치지도 하나뿐")
            continue
        full = filled(row, q["area"], floors)
        if full is not None and full < THIN:
            hold("대장 연면적이 윤곽을 채우지 못함")
            continue
        use = (row["use"] if row else None) or None
        per, _ = storey.floor_height(table, use, approved or str(year or ""), floors)
        tall = next((h for h in ((row["height"] if row else 0), q["tall"]) if h and 2.4 <= h / floors <= 8), None)
        measured = tall is not None
        tall = round(tall if measured else floors * per, 2)
        # 옛 건물이 새 건물의 60%보다 높아도, 대장이 그 자리의 옛 건물보다 나중에 승인한 더 높은 건물을 말하면 다시 지은 것이다.
        under = [b for b in q["near"] if b["inside"] >= .5 and b["inside"] * shapely.from_wkb(b["g"]).area >= .25 * q["area"]]
        rebuilt = bool(row and year and under and all(b["year"] and b["year"] < year - 1 for b in under)) and max(b["heightM"] or 0 for b in under) < .85 * tall
        if q["top"] >= LOW * floors and not rebuilt:
            hold("비슷한 층수의 건물이 이미 섬")
            continue
        if any(b["inside"] > .3 and (standing.get(b["key"]) or 0) >= LOW * tall for b in q["near"]):
            hold("부품 모형이 그 높이로 섬")
            continue
        if q["best"] >= SAME:
            # 윤곽이 같다: 새로 지은 건물이거나, 대장과 수치지도가 함께 브이월드의 층수가 틀렸다고 말할 때만 고친다.
            twin = max(q["near"], key=lambda b: iou(shapely.from_wkb(b["g"]), g))
            newer = bool(row and year and twin["year"] and year > twin["year"])
            agree = bool(row and q["ngii"] and abs(floors - q["ngii"]) <= max(1, .1 * floors))
            if not newer and not agree:
                hold("윤곽이 같고 근거가 하나뿐")
                continue
            if not newer and (full is None or not FULL[0] <= full <= FULL[1]):
                hold("값만 올리기에는 대장 연면적이 맞지 않음")
                continue
            if not newer:
                up.append({**info, "old": twin["key"], "home": twin["tile"], "was": [twin["floors"], twin["heightM"]], "heightM": tall, "measured": measured})
                continue
        # 그 자리에서 뺄 옛 도형: 새 윤곽 안에 있거나 같은 필지에 있고, 수치지도와 OSM에 남아 있지 않은 것.
        gone, clash, touched = replaced(q, g, tall, year, unary_union([land[i][1] for i in q["lots"]]), standing, [r for pnu in dict.fromkeys(land[i][0] for i in q["lots"]) for r in rows_of[pnu]])
        if touched:
            hold("남는 건물과 겹침")
            continue
        proof = "대장" if row else "수치지도와 OSM" if q["ngii"] and q["osm"] else "수치지도" if q["ngii"] else "OSM"
        if clash > .2 * q["area"]:
            hold("남는 건물과 겹침")
            continue
        if proof == "OSM" and q["cover"] >= .3 and not (year and all(not b["year"] or b["year"] < year for b in gone)):
            hold("OSM 한 자료뿐이고 옛 도형보다 새롭다는 해가 없음")
            continue
        ox, oy = tiles.middle(q["tile"])
        if q["tile"] not in lanes:
            lanes[q["tile"]] = [(r["role"], shapely.LineString([(ox + x, oy - z) for x, z in line])) for r in tiles.layer(q["tile"], "mobility").get("roads", []) if r["role"] in DRIVEN for line in r["centerlines"] if len(line) > 1]
        met, inner = collections.Counter(), g.buffer(-INSET)
        for role, line in lanes[q["tile"]]:
            met[role in ("service", "track")] += line.intersection(inner).length
        if met[False] > 1 or met[True] > 25:
            info["road"] = [round(met[False], 1), round(met[True], 1)]
            hold("차도를 막음")
            continue
        near = lambda ring: [[round(x - ox, 2), round(oy - y, 2)] for x, y in ring]
        parts = []
        for p in sorted(getattr(g, "geoms", [g]), key=lambda p: -p.area):
            if p.area >= 20:
                c = p.representative_point() if not p.contains(p.centroid) else p.centroid
                parts.append({"ring": near(p.exterior.coords), "holes": [near(h.coords) for h in p.interiors if Polygon(h).area > 4], "point": near([(c.x, c.y)])[0]})
        text = f"{use or ''} {row['use_note'] if row else ''}"
        item = dict(key=q["key"], tile=q["tile"], name=info["name"], floors=floors, heightM=tall, heightQuality="register_height" if measured else "display_estimate", year=year, use=use, structure=(row["structure"] or None) if row else None,
                    role=next((r for word, r in ROLES if word in text), None) or ("apartments" if q["use"] == "apartments" else "yes"), roof="flat", parts=parts, gone=sorted({b["key"] for b in gone} - {q["key"]}))
        razed |= {b["key"] for b in gone}
        if floors >= a.floors[0]:
            for lot in q["lots"]:
                yards.setdefault(lot, set()).update([*q["names"], info["name"]])
        add.append({"item": {k: v for k, v in item.items() if v is not None}, "why": {**info, "proof": proof, "all": q["all"], "gone": [(b["key"], b["floors"], b["year"], b["inside"], b["far"], b["seen"]) for b in gone]}})
    Path(a.out).write_text(json.dumps({"add": add, "raise": up, "held": list(held.values())}, ensure_ascii=False))
    if a.listed:
        path = Path(a.listed)
        book = json.loads(path.read_text())
        have = {b["key"] for b in book["buildings"]}
        rows = [x["item"] for x in add] + [{"key": u["old"], "tile": u["home"], **({"name": u["name"]} if u["name"] else {}), "floors": u["floors"], "heightM": u["heightM"], "heightQuality": "register_height" if u["measured"] else "display_estimate"} for u in up]
        book["buildings"] = sorted(book["buildings"] + [r for r in rows if r["key"] not in have], key=lambda b: (b["tile"], b["key"]))
        line = lambda value: json.dumps(value, ensure_ascii=False, separators=(",", ":"))
        path.write_text('{"v":1,"note":' + line(book["note"]) + ',"buildings":[\n' + ",\n".join(map(line, book["buildings"])) + "\n]}\n")
    print(json.dumps({"add": len(add), "raise": len(up), "held": collections.Counter(h["why"] for h in held.values()), "근거": collections.Counter(x["why"]["proof"] for x in add)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
