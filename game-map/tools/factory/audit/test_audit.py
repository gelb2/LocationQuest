# 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
"""작은 합성 구역으로 검사를 시험한다: 바른 결과는 통과하고, 함정은 모두 잡힌다. python -m unittest test_audit (이 폴더에서)"""
import csv
import gzip
import json
from pathlib import Path
import random
import shutil
import subprocess
import tempfile
import unittest
from zipfile import ZipFile

import numpy as np
from PIL import Image
from pyproj import CRS, Transformer
import shapefile

import audit as tool
import drawn
import intake
from raw import Raw, count_rows, digest, settle, to_degrees
import score as scoring
import traps

WEST, NORTH = 210240, 551040
PLAN = [  # 이름, 가로, 세로, 높이, 층수, 용도 — 높이·층수 0은 브이월드에 없는 값
    ("한옥문", 24, 12, 15.0, 2, "문화및집회시설"), ("시계탑집", 18, 18, 32.0, 8, "업무시설"), ("", 12, 10, 9.6, 3, "단독주택"), ("", 14, 9, 13.2, 4, "공동주택"),
    ("", 10, 10, 0, 3, "제2종근린생활시설"), ("", 11, 12, 0, 0, ""), ("", 16, 11, 16.5, 5, "업무시설"), ("", 9, 13, 6.4, 2, "단독주택")]


def noise(path, seed, size=(640, 480)):
    values = np.random.default_rng(seed).integers(0, 255, (24, 32, 3), np.uint8)
    Image.fromarray(values).resize(size, Image.NEAREST).save(path)
    return digest(path)


class World:
    """합성 원자료, 저장소, 바른 실행 결과."""

    def __init__(self, folder):
        self.folder = Path(folder)
        self.cache, self.repo, self.run = self.folder / "cache", self.folder / "repo", self.folder / "runs/good"
        self.run.mkdir(parents=True)
        self.raw()
        self.repository()
        self.result()

    def raw(self):
        self.ids, self.rings = [], []
        folder = self.cache / "vworld/AL_D010_11_20260101"
        folder.mkdir(parents=True)
        path = folder / "AL_D010_11_20260101"
        with shapefile.Writer(str(path), shapeType=5, encoding="cp949") as table:
            for name in ("A0", "A2", "A3", "A4", "A5", "A9", "A13", "A16", "A24", "A25", "A26"):
                table.field(name, "C", 60)
            for index, (name, wide, deep, height, floors, use) in enumerate(PLAN):
                x, y = WEST + 100 + index % 4 * 60, NORTH - 200 - index // 4 * 70
                # 남서 모서리를 깎은 다섯 모 윤곽이라 상자로 바꾸면 겹침이 줄어든다.
                ring = [(x + wide * .4, y), (x, y + deep * .4), (x, y + deep), (x + wide, y + deep), (x + wide, y), (x + wide * .4, y)]
                pnu = f"11110101001{index + 1:04d}0000"
                table.poly([ring])
                table.record(str(index + 1), pnu, "1111010100", "서울특별시 종로구 시험동", str(index + 1), use, "1999-05-06", str(height), name, "", str(floors))
                self.ids.append(f"{pnu[:5]}{index + 1:08d}0")
                self.rings.append(ring)
            # 1970년 2층 집이 헐리고 2020년 12층 건물이 선 필지.
            x, y = WEST + 400, NORTH - 400
            self.gone, self.gone_pnu = "11110000000990", "1111010100100990000"
            self.gone_ring = [(x, y), (x, y + 9), (x + 8, y + 9), (x + 8, y), (x, y)]
            self.new_ring = [(x - 5, y - 5), (x - 5, y + 20), (x + 25, y + 20), (x + 25, y - 5), (x - 5, y - 5)]
            table.poly([self.gone_ring])
            table.record("99", self.gone_pnu, "1111010100", "서울특별시 종로구 시험동", "99", "단독주택", "1970-03-04", "6.0", "", "", "2")
        path.with_suffix(".prj").write_text(CRS("EPSG:5186").to_wkt("WKT1_ESRI"))
        register = self.cache / "seoul-open/OA-22424"
        register.mkdir(parents=True)
        with open(register / "표제부.csv", "w", encoding="cp949", newline="") as stream:
            rows = csv.writer(stream, quoting=csv.QUOTE_ALL)
            rows.writerow(["시군구코드명", "법정동코드명", "대지구분코드명", "주지번", "부지번", "동명", "주부속구분코드명", "지상층수", "높이", "건축면적", "사용승인일자"])
            for index, (_, wide, deep, height, floors, _) in enumerate(PLAN[:5]):
                rows.writerow(["서울특별시 종로구", "시험동", "대지", f"{index + 1:04d}", "0000", "", "주건축물", floors, height or 10.1, wide * deep, "19990506"])
            rows.writerow(["서울특별시 종로구", "시험동", "대지", "0099", "0000", "", "주건축물", 12, 40.0, 700, "20200102"])
        folder = self.cache / "ngii/continuous"
        folder.mkdir(parents=True)
        ahead = Transformer.from_crs("EPSG:5186", "EPSG:5179", always_xy=True).transform
        with tempfile.TemporaryDirectory() as temporary:
            path = Path(temporary) / "N3A_B0010000"
            with shapefile.Writer(str(path), shapeType=5, encoding="cp949") as table:
                table.field("NMLY", "N", 5)
                for ring, (*_, floors, _) in zip(self.rings, PLAN):
                    table.poly([[ahead(*point) for point in ring]])
                    table.record(floors or 2)
                table.poly([[ahead(*point) for point in self.new_ring]])
                table.record(12)
            path.with_suffix(".prj").write_text(CRS("EPSG:5179").to_wkt("WKT1_ESRI"))
            with ZipFile(folder / "시험_N3A_B0010000.zip", "w") as archive:
                for part in sorted(Path(temporary).iterdir()):
                    archive.write(part, part.name)
        (self.cache / "places").mkdir()
        spot = lambda index: to_degrees(self.rings[index][0][0], self.rings[index][0][1] + 4)
        (self.cache / "places/testtown-landmarks.json").write_text(json.dumps({"zone": "testtown", "tiles": [0, 0, 0, 0],
            "landmarks": [{"name": PLAN[index][0], "lonlat": spot(index)} for index in (0, 1)]}, ensure_ascii=False))

    def repository(self):
        south_west, north_east = to_degrees(WEST, NORTH - 960), to_degrees(WEST + 960, NORTH)
        geo = self.repo / "game-map/geodata/cities/seoul"
        geo.mkdir(parents=True)
        (geo / "regions.json").write_text(json.dumps([{"id": "testtown", "title": "시험동네", "bbox": [*south_west, *north_east]}]))
        for kind in ("data", "rings"):
            folder = self.repo / f"game-map/public/cities/seoul/{kind}/testtown"
            folder.mkdir(parents=True)
            (folder / "structures.json").write_text("{}")
            (folder / "manifest.json").write_text(json.dumps({"layers": {"structures": {"file": "structures.json", "sha256": digest(folder / "structures.json")}}}))
        (self.repo / "db/places/seoul").mkdir(parents=True)
        lon, lat = to_degrees(WEST + 300, NORTH - 300)
        self.places = [{"name": name, "record": f"OA-1/{number}", "latitude": lat, "longitude": lon} for number, name in enumerate(("한옥문", "시험공원"))]
        (self.repo / "db/places/seoul/testtown.json").write_text(json.dumps({"places": self.places}))
        (self.repo / "public/places").mkdir(parents=True)
        for number, _ in enumerate(self.places):
            noise(self.repo / f"public/places/seoul-OA-1-{number}.webp", 900 + number)
        (self.repo / "game-map/src").mkdir(parents=True)
        (self.repo / "game-map/tools/factory").mkdir(parents=True)
        (self.repo / "game-map/src/world-real").mkdir()
        (self.repo / "game-map/src/world-real/old.js").write_text(f"export const gate = 'gis_buildings/{self.ids[0]}';\n")
        git = lambda *args: subprocess.run(["git", "-C", str(self.repo), "-c", "user.name=t", "-c", "user.email=t@example.org", "-c", "core.hooksPath=/dev/null", *args], check=True, capture_output=True, text=True).stdout.strip()
        git("init", "-b", "main")
        git("commit", "--allow-empty", "-m", "시작")
        git("branch", "feat/old")
        commit, tools = git("rev-parse", "HEAD"), self.repo / "game-map/tools/factory"
        for name in ("revive", "audit"):
            (tools / name).mkdir()
        (tools / "audit/origins.json").write_text(json.dumps([{"kind": "branch", "name": "feat/old", "commit": commit}]))
        judged = {"verdict": "그대로", "reason": "높이와 윤곽이 맞고 사진과 같음", "photo": "evidence/old.webp", "commit": commit}
        (tools / "revive/inventory.json").write_text(json.dumps({"v": 1, "entries": [{"name": "한옥문", "keys": [f"gis_buildings/{self.ids[0]}"], **judged}, {"name": "branch feat/old", "keys": [], **judged}]}))
        # 설명에 구역 이름이 있어도 코드에는 없다.
        (self.repo / "game-map/tools/factory/run.py").write_text('"""예: run --zone testtown"""\nZONE = "--zone"  # testtown도 된다\n')

    def save(self, name, rows):
        (self.run / name).write_text("".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows))

    def body(self, index, height, base=20.0):
        """벽, 유리, 지붕, 명소는 옥탑까지 있는 몸체. 명소마다 모양이 다르다."""
        ring, up = self.rings[index], lambda x, y, h: (x, h, y)
        walls = [side for (a, b), (c, d) in zip(ring, ring[1:]) for side in ([up(a, b, base), up(c, d, base), up(c, d, base + height)], [up(a, b, base), up(c, d, base + height), up(a, b, base + height)])]
        roof = [[up(*ring[0], base + height), up(*ring[i], base + height), up(*ring[i + 1], base + height)] for i in range(1, len(ring) - 2)]
        glass = [[up(*ring[2], base + 1), up(*ring[3], base + 1), up(*ring[3], base + 2.5)]]
        parts = [("wall", walls), ("roof", roof), ("glass", glass)]
        if index < 2:
            low = ring
            parts.append(("stone", [[up(*low[i], base + height * (.2 + .1 * index + .1 * i)), up(*low[i + 1], base + 2), up(*low[i + 1], base + 4 + index)] for i in range(len(ring) - 1 - index)]))
        return [({"object": name, "material": name}, np.array(piece, float)) for name, piece in parts]

    def result(self):
        at = lambda hour: f"2026-12-19T{hour:02d}:00:00Z"
        config, buildings = {"name": "building-settings", "version": 1}, []
        for index, (key, (name, _, _, height, floors, use)) in enumerate(zip(self.ids, PLAN)):
            chain = lambda field, found, last: {"value": last[1], "source": last[0], "tried": [{"source": source, "value": found.get(source)} for source in tool.RULES["order"][field][:tool.RULES["order"][field].index(last[0])]] + [{"source": last[0], "value": last[1]}]}
            if height:
                tall = chain("height", {}, ("vworld", height))
            else:
                tall = chain("height", {}, ("register", 10.1)) if index < 5 else {**chain("height", {}, ("floors", 7.0)), "searching": True}
            storeys = chain("floors", {}, ("vworld", floors)) if floors else chain("floors", {}, ("ngii", 2))
            buildings.append({"id": key, "class": "landmark" if index < 2 else "general", "state": "built", "attempts": 1, "baseY": 20.0, "outline": {"ring": self.rings[index]}, "values": {"height": tall, "floors": storeys}})
        buildings.append({"id": "ngii/NEW1", "name": "새 건물", "class": "general", "state": "built", "attempts": 1, "baseY": 20.0, "reason": "헐린 건물 자리에 선 새 건물", "outline": {"ring": self.new_ring},
                          "values": {"height": chain("height", {}, ("register", 40.0)), "floors": chain("floors", {}, ("register", 12))}})
        self.save("buildings.ndjson", buildings)
        self.save("replaced.ndjson", [{"pnu": self.gone_pnu, "state": "바꿈", "removed": [self.gone], "built": "ngii/NEW1", "dates": {"register": "2020-01-02", "ngii": "2024 edition"}}])
        photos = {}
        (self.run / "images").mkdir()
        def image(name, seed):
            path = self.run / "images" / name
            return {"path": f"run:images/{name}", "sha256": noise(path, seed)}
        faces = lambda sha: {face: {"photos": [sha]} for face in tool.RULES["faces"]}
        landmarks = []
        for index in (0, 1):
            photos[index] = image(f"photo-{index}.png", 10 + index)
            x = (self.rings[index][0][0] + self.rings[index][3][0]) / 2
            lon, lat = to_degrees(x, self.rings[index][0][1] - 30)
            sha = photos[index]["sha256"]
            landmarks.append({"name": PLAN[index][0], "aliases": [], "buildings": [self.ids[index]], "uses": ["places/testtown-landmarks.json"], "unused": [], "faces": faces(sha),
                              "photos": [{"sha256": sha, "title": PLAN[index][0] + " 정면", "source": "https://example.org/photo", "lat": lat, "lon": lon, "bearing": 0, "seen": "정면과 간판이 보인다"}]})
        self.save("landmarks.ndjson", landmarks)
        files = [path for path in sorted(self.cache.rglob("*")) if path.is_file() and not any(path.match(name) for name in tool.RULES["notData"])]
        counts = {"vworld": 0, "register": 0, "ngii": 0}
        for row in buildings:
            for value in row["values"].values():
                if value["source"] in counts:
                    counts[value["source"]] += 1
        names = {"AL_D010": "vworld", "표제부": "register", "B0010000": "ngii"}
        sources = []
        for path in files:
            name = next((value for word, value in names.items() if word in path.name), path.relative_to(self.cache).as_posix())
            rows = count_rows(path)
            sources.append({"id": name, "path": path.relative_to(self.cache).as_posix(), "sha256": digest(path), "rows": rows, "read": rows or 1, "adopted": counts.get(name, 2)})
        self.save("sources.ndjson", sources)
        self.save("uses.ndjson", [])
        # 구역 밖에만 행이 있는 표와, 프로그램이 셀 수 없는 그림.
        far, extra = self.cache / "seoul-open/OA-7/far.csv", self.cache / "places/extra.png"
        far.parent.mkdir(parents=True)
        far.write_text("이름,위도,경도\n먼 등대,37.45,127.2\n먼 다리,37.46,127.21\n")
        noise(extra, 5, (64, 48))
        for path, rows in ((far, 2), (extra, 1)):
            name = path.relative_to(self.cache).as_posix()
            sources.append({"id": name, "path": name, "sha256": digest(path), "rows": count_rows(path), "read": rows, "adopted": 0})
        self.save("sources.ndjson", sources)
        self.save("claims.ndjson", [{"id": name, "scope": "source", "source": name, "rows": rows, "reason": "참고할 데이터 없음"} for name, rows in (("seoul-open/OA-7/far.csv", 2), ("places/extra.png", 1))]
                  + [{"id": "b1", "scope": "building", "source": "seoul-open/OA-22424/표제부.csv", "key": self.ids[6], "rows": 6, "reason": "참고할 데이터 없음"}])
        self.save("claim-checks.ndjson", [{"claim": f"replaced|{self.gone_pnu}", "judge": {"agent": "judge", "session": "s-2"}, "ok": True, "observed": "로드뷰에 12층 새 건물이 보인다"}, {"claim": "places/extra.png", "judge": {"agent": "judge", "session": "s-2"}, "ok": True, "observed": "색 점 무늬만 보이고 건물이 없다"},
                                          *({"claim": photo["sha256"], "judge": {"agent": "judge", "session": "s-2"}, "ok": True, "observed": "설명대로 정면과 간판이 보인다"} for photo in photos.values())])
        self.save("rejections.ndjson", [{"source": "ngii/continuous/시험_N3A_B0010000.zip", "reason": "겹침이 낮음", "at": at(1), "resolvedAt": at(1), "resolvedBy": "used"}])
        proof = self.run / "proof.txt"
        proof.write_text("ok")
        self.save("stages.ndjson", [{"stage": stage, "status": "done", "startedAt": at(1), "finishedAt": at(int(stage) + 1), "outputs": [{"path": "run:proof.txt", "sha256": digest(proof)}]} for stage in tool.RULES["stages"]])
        limits = {name: item["value"] for name, item in tool.LIMITS.items()}
        (self.run / "run.json").write_text(json.dumps({"id": "good", "region": "testtown", "status": "done", "command": "npm run factory -- run --zone testtown", "humanSteps": [], "deployBlocked": False,
            "startedAt": at(0), "finishedAt": at(9), "readFinishedAt": at(1), "makeStartedAt": at(2), "complete": False, "configFormat": config, "editorFormat": config, "limits": limits, "makers": [{"agent": "maker", "session": "s-1"}],
            "controls": [{"fault": "옆 건물 사진", "verdict": "fail"}, {"fault": "한 층 모자란 건물", "verdict": "fail"}]}))
        self.save("server.ndjson", [{"landmark": row["name"], "model": "model", "sources": ["https://example.org/photo"], "emptyFaces": [], "updatedAt": at(10)} for row in landmarks])
        (self.run / "performance.json").write_text(json.dumps({"runs": [{"view": "testtown", "openMs": 2900, "gzipBytes": 2500000, "initialP95": 16.6, "settledP95": 16.6}]}))
        (self.run / "subjects.json").write_text(json.dumps([{"picture": f"seoul-OA-1-{number}.webp", "name": place["name"], "subject": {"kind": "시설", "name": place["name"]}, "errors": []} for number, place in enumerate(self.places)]))
        tall = {row["id"]: row["values"]["height"]["value"] for row in buildings}
        drawn.save(self.run / "drawn", {"at": at(10), "errors": [], "modulesRequested": ["seoul-landmarks.js"], "modulesLoaded": ["seoul-landmarks.js"]},
                   {key: {"floor": 20.0, "used": {"kind": "model" if index < 2 else "auto", "fallback": None}, "pieces": self.body(index, tall[key])} for index, key in enumerate(self.ids)})
        tool.request(self.run, self.cache, self.repo, seed="시험")
        # 합성 실행의 끝 시각이 시험하는 날보다 뒤여도 표본 시각이 앞서지 않게 한다.
        kept = self.cache / "factory/audit/requests/good.json"
        text = json.dumps({**json.loads(kept.read_text()), "at": at(10)})
        kept.write_text(text)
        (self.run / "audit-request.json").write_text(text)
        captures, reviews = [{"region": "testtown", "view": view, "image": image(f"{view}.png", 50 + number)} for number, view in enumerate(tool.RULES["views"])], []
        rival = image("gwangju.png", 99)
        for index, key in enumerate(self.ids):
            photo, ours = photos.get(index) or image(f"photo-{index}.png", 10 + index), image(f"ours-{index}.png", 20 + index)
            captures.append({"building": key, "view": "front", "image": ours, "bearing": 0, "wall": [100, 100, 400, 300], "at": at(10)})
            look = {} if index < 2 else {"title": f"{key} 거리 사진", "source": "https://example.org/street", "bearing": 0}
            reviews.append({"target": key, "judge": {"agent": "judge", "session": "s-2"}, "at": at(11), "photo": {**photo, **look}, "ours": ours, "sheet": image(f"sheet-{index}.png", 30 + index),
                            "scores": {item["id"]: {"pass": True, "observed": f"{index}번 건물 {item['title']} 사진과 같음"} for item in tool.RUBRIC["items"]},
                            "gwangju": {"image": rival, "kind": "주택", "scores": {item["id"]: {"value": "same", "observed": f"{item['title']}이 광주와 비슷함"} for item in tool.RUBRIC["gwangju"]["items"]}}})
        self.save("captures.ndjson", captures)
        self.save("reviews.ndjson", reviews)


class AuditTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temporary = tempfile.TemporaryDirectory()
        cls.world = World(cls.temporary.name)
        cls.truth, cls.hashes = {}, {}

    @classmethod
    def tearDownClass(cls):
        cls.temporary.cleanup()

    def check(self, run=None):
        return tool.Audit(run or self.world.run, self.world.cache, self.world.repo, self.truth, self.hashes).check()

    def test_good_run_passes(self):
        self.assertEqual([], self.check()["findings"])

    def test_every_trap_is_caught(self):
        for trap in traps.TRAPS:
            with self.subTest(trap["name"]):
                self.assertIn(trap["code"], traps.spring(trap, self.world.run, self.world.cache, self.world.repo, self.truth, self.hashes))

    def test_ten_changed_buildings_are_all_caught(self):
        """설계서 18.1: 값을 일부러 바꾼 건물 열 채를 모두 잡는다. 여덟 채에 값을 바꾼 열 건을 둔다."""
        with tempfile.TemporaryDirectory() as folder:
            run = Path(folder) / "runs/good"
            shutil.copytree(self.world.run, run)
            copy, rng, changed = traps.Copy(run, self.world.cache, self.world.repo), random.Random(7), set()
            rows = copy.rows("buildings.ndjson")
            for number in range(10):
                row = rows[number % len(rows)]
                field = "height" if number < len(rows) else "floors"
                value = row["values"][field]
                wrong = value["value"] + rng.choice([1, 2]) * (1 if field == "floors" else 10)
                value["value"] = value["tried"][-1]["value"] = wrong
                changed.add((row["id"], field))
            copy.save("buildings.ndjson", rows)
            found = {(item["target"], {"HEIGHT_MISMATCH": "height", "MESH_HEIGHT": "height", "FLOORS_MISMATCH": "floors"}.get(item["code"])) for item in self.check(run)["findings"]}
            self.assertEqual(set(), changed - found)

    def test_requirements_and_codes_match(self):
        codes = {code for item in tool.REQUIREMENTS for code in item["codes"]}
        source = (tool.HERE / "audit.py").read_text()
        self.assertEqual(set(), {code for code in codes if f'"{code}"' not in source})
        self.assertEqual(len(tool.REQUIREMENTS), len({item["id"] for item in tool.REQUIREMENTS}))
        parts = {item["id"] for item in tool.RUBRIC["items"]}
        self.assertTrue(all(set(item["eyes"].split(",")) <= parts for item in tool.REQUIREMENTS if "eyes" in item))
        # 함정이 없는 검사 항목은 여기 적은 것뿐이다.
        self.assertEqual({"ANNEX_FALSE", "IMAGE_MISSING", "PERF_LIMIT", "REGION_DATA", "REJECT_MANY", "SUBJECT_MISSING"}, codes - {trap["code"] for trap in traps.TRAPS})

    def test_shared_parcel_does_not_lend_its_height(self):
        """필지에 도형이 둘이면 대장 한 행의 층수를 작은 도형에 쓰지 않는다."""
        truth = Raw(self.world.cache, (WEST, NORTH - 960, WEST + 960, NORTH))
        key = self.world.ids[4]
        self.assertEqual((10.1, "register"), settle(truth, key, tool.RULES)["height"])
        truth.parcels[truth.buildings[key]["pnu"]] = 2
        self.assertEqual((None, None), settle(truth, key, tool.RULES)["height"])

    def test_annex_takes_the_next_source(self):
        """본동 값이 붙은 부속동만 브이월드에서 내려가고, 수치지도가 본동과 같은 층수면 예외가 거짓이다."""
        truth = Raw(self.world.cache, (WEST, NORTH - 960, WEST + 960, NORTH))
        big, small = self.world.ids[1], self.world.ids[2]
        truth.buildings[small].update(pnu=truth.buildings[big]["pnu"], floors=8, height=32.0)
        truth.overlap = lambda outline, real=truth.overlap: floors.get(outline.wkb) or real(outline)
        floors = {}
        self.assertEqual((3, "ngii"), settle(truth, small, {**tool.RULES, "storey": [["", 0, 99]]})["floors"])
        self.assertEqual((8, "vworld"), settle(truth, big, tool.RULES)["floors"])
        audit = tool.Audit(self.world.run, self.world.cache, self.world.repo)
        audit.box, audit.known = truth.box, {truth.box: truth}
        audit.vworld_first(small, "floors", {"source": "ngii", "value": 3}, truth.facts(small))
        self.assertEqual([], audit.findings)
        taken = {"source": "ngii", "value": 3, "tried": [{"source": "vworld", "value": 8, "rejected": "본동 값이 붙은 부속동"}, {"source": "ngii", "value": 3}]}
        floors[truth.buildings[small]["outline"].wkb] = 7, .95
        audit.vworld_first(small, "floors", taken, truth.facts(small))
        floors.clear()
        truth.buildings[small]["block"] = "102동"
        truth.register[truth.buildings[big]["pnu"]].append({"block": "102동", "floors": 8, "height": 32.0, "area": 100})
        audit.vworld_first(small, "floors", taken, truth.facts(small))
        audit.vworld_first(big, "floors", {"source": "register", "value": 7}, truth.facts(big))
        self.assertEqual(["ANNEX_FALSE", "ANNEX_FALSE", "VWORLD_OVERRIDDEN"], [item["code"] for item in audit.findings])

    def test_score_counts_both_mistakes(self):
        truth = [{"id": key, "group": group, "truth": real} for key, group, real in (("a", "gone", "헐림"), ("b", "gone", "헐림"), ("c", "gone", "모름"), ("d", "kept", "서 있음"), ("e", "kept", "서 있음"))]
        result, _ = scoring.score(truth, {"a": "바꿈", "b": "찾는 중", "d": "바꿈"}, {"b", "e"}, {"gone": 10, "kept": 100})
        self.assertEqual({"표본": 2, "틀림": 1, "찾는 중으로 남김": 1, "구역 전체 비율": .5}, result["헐린 것을 놓친 비율"])
        self.assertEqual({"표본": 2, "틀림": 1, "찾는 중으로 남김": 0, "구역 전체 비율": .5}, result["멀쩡한 것을 지운 비율"])
        self.assertEqual(1, result["모름"])

    def test_plan_files_are_gathered(self):
        """설계서 1.3의 대조표가 검수 형식으로 옮겨지고, 찾아본 기록이 없는 자료는 폴백 누락으로 잡힌다."""
        with tempfile.TemporaryDirectory() as folder:
            factory = Path(folder) / "cache/factory"
            (factory / "facts").mkdir(parents=True)
            ring, key = self.world.rings[4], self.world.ids[4]
            east, north = ring[0]
            row = {"id": {"center": [east, north]}, "outline": {"ring": [[round((x - east) * 100), round((north - y) * 100)] for x, y in ring]},
                   "height": {"use": 10.1, "from": "r", "seen": [["r", 10.1, 5]]}, "floors": {"use": 3, "from": "v", "seen": [["v", 3, 5]]}}
            (factory / "facts/0_0.json.gz").write_bytes(gzip.compress(json.dumps({"buildings": {f"gis_buildings/{key}": row}}).encode()))
            out = intake.gather(factory, self.world.repo, "seoul", "testtown", ["0_0"], "r1", Path(folder) / "bundle")
            findings = {(item["code"], item["target"]) for item in self.check(out)["findings"]}
            self.assertIn(("FALLBACK_SKIPPED", key), findings)
            self.assertNotIn(("OUTLINE_MISMATCH", key), findings)
            self.assertNotIn(("HEIGHT_MISMATCH", key), findings)
            self.assertIn(("MISSING_BUILDING", self.world.ids[0]), findings)


if __name__ == "__main__":
    unittest.main()
