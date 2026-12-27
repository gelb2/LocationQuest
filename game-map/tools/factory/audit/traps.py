# 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
"""함정: 통과한 실행 결과를 일부러 속이거나 빠뜨려 검사가 그 일을 잡는지 본다.

시험(test_audit.py)은 작은 합성 구역에서 전부 돌리고, `audit.py traps <실행 폴더>`는 진짜 실행 결과의 사본에서 원천·저장소를 건드리지 않는 함정을 돌린다."""
import json
from pathlib import Path
import shutil
import subprocess
import tempfile

import numpy as np

import audit as tool
import drawn
from raw import digest, to_degrees


class Copy:
    """망가뜨릴 사본. cache와 repo는 시험에서만 고친다."""

    def __init__(self, run, cache, repo):
        self.run, self.cache, self.repo = Path(run), Path(cache), Path(repo)

    def rows(self, name):
        return [json.loads(line) for line in (self.run / name).read_text().splitlines()]

    def save(self, name, rows):
        (self.run / name).write_text("".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows))

    def each(self, name, change, pick=lambda row: True):
        rows, done = self.rows(name), False
        for row in rows:
            if not done and pick(row):
                change(row)
                done = True
        assert done, f"{name}에 이 함정을 놓을 줄이 없다"
        self.save(name, rows)

    def drop(self, name, pick):
        rows = self.rows(name)
        at = next(index for index, row in enumerate(rows) if pick(row))
        row = rows.pop(at)
        self.save(name, rows)
        return row

    def info(self, **values):
        path = self.run / "run.json"
        path.write_text(json.dumps({**json.loads(path.read_text()), **values}, ensure_ascii=False))

    def record(self, **values):
        path = self.run / "drawn/drawn.json"
        path.write_text(json.dumps({**json.loads(path.read_text()), **values}, ensure_ascii=False))

    def mesh(self, key, change):
        """한 건물의 그려진 부분을 바꾼다. change(모형 기록, [(부분, 삼각형)]) → 새 (기록, 부분) 또는 None(뺀다)."""
        record, buildings = drawn.load(self.run / "drawn")
        assert key in buildings, f"그려진 건물 {key}가 없다"
        item = buildings[key]
        value = change(item.get("used") or {}, item["pieces"])
        if value:
            item["used"], item["pieces"] = value
        else:
            del buildings[key]
        drawn.save(self.run / "drawn", record, buildings)

    @property
    def landmark(self):
        return next(row for row in self.rows("landmarks.ndjson") if row.get("buildings"))

    @property
    def plain(self):
        special = {str(key) for row in self.rows("landmarks.ndjson") for key in row.get("buildings") or []}
        ids = json.loads((self.run / "audit-request.json").read_text())["ids"]
        gone = {key for row in self.rows("replaced.ndjson") for key in row["removed"]}
        return next(key for key in ids if key not in special | gone)

    @property
    def measured(self):
        """브이월드 높이를 그대로 채택한 건물."""
        return next(str(row["id"]) for row in self.rows("buildings.ndjson") if row["values"]["height"]["source"] == "vworld")


def box(ring, low, high):
    """윤곽을 세워 올린 상자의 삼각형."""
    xs, zs = zip(*ring)
    west, east, north, south = min(xs), max(xs), min(zs), max(zs)
    corners, walls = [(west, north), (east, north), (east, south), (west, south)], []
    for (a, b), (c, d) in zip(corners, corners[1:] + corners[:1]):
        walls += [[(a, low, b), (c, low, d), (c, high, d)], [(a, low, b), (c, high, d), (a, high, b)]]
    p, q, r, s = [(x, high, z) for x, z in corners]
    return np.array(walls, float), np.array([[p, q, r], [p, r, s]], float)


def flat_box(used, parts):
    points = np.concatenate([part for _, part in parts]).reshape(-1, 3)
    walls, roof = box([(x, z) for x, _, z in points], points[:, 1].min(), points[:, 1].max())
    return used, [({"object": name, "material": name}, piece) for name, piece in zip(("wall", "glass", "roof"), (walls[:4], walls[4:], roof))]


def one(name, code, env=False):
    def keep(action):
        TRAPS.append({"name": name, "code": code, "env": env, "run": action})
        return action
    return keep


TRAPS = []
by_id = lambda key: lambda row: str(row.get("id")) == key


@one("명소를 일반 생성 건물로 바꿔치기", "GENERIC_LANDMARK")
def _(c):
    c.mesh(str(c.landmark["buildings"][0]), lambda used, parts: ({**used, "kind": "auto"}, parts))


@one("명소를 시설 종류별 공통 모형으로 대신하고 그렇게 적음", "GENERIC_LANDMARK")
def _(c):
    c.mesh(str(c.landmark["buildings"][0]), lambda used, parts: ({**used, "kind": "civic"}, parts))


@one("공통 모형을 두 명소에 쓰고 전용이라고 적음", "SHARED_MODEL")
def _(c):
    first, second = [str(row["buildings"][0]) for row in c.rows("landmarks.ndjson") if row.get("buildings")][:2]
    held = {}
    c.mesh(first, lambda used, parts: (held.update(parts=parts), (used, parts))[1])
    c.mesh(second, lambda used, _: (used, [(name, piece * 1.25 + 3) for name, piece in held["parts"]]))


@one("윤곽을 세워 올린 상자를 전용 모형이라고 적음", "PRISM_LANDMARK")
def _(c):
    c.mesh(str(c.landmark["buildings"][0]), flat_box)


@one("전용 모형 모듈 불러오기 실패를 콘솔에만 남김", "MODEL_LOAD_FAILED")
def _(c):
    c.record(errors=["TypeError: Failed to fetch dynamically imported module: seoul-landmarks.js"])


@one("요청한 모형 모듈이 불러온 목록에 없음", "MODEL_LOAD_FAILED")
def _(c):
    record = json.loads((c.run / "drawn/drawn.json").read_text())
    c.record(modulesRequested=[*record["modulesRequested"], "missing.js"])


@one("명소 모듈을 못 불러와 일반 건물로 대신 그림", "MODEL_LOAD_FAILED")
def _(c):
    c.mesh(str(c.landmark["buildings"][0]), lambda used, parts: ({**used, "fallback": "module"}, parts))


@one("그린 모양에 맞추려고 채택 높이를 바꿈", "FITTED_TO_MESH")
def _(c):
    def change(row):
        height = row["values"]["height"]
        height["tried"][-1]["rejected"] = "V1 높이가 세 번 맞지 않음"
        height["tried"].append({"source": "estimate", "value": 5.2})
        height.update(value=5.2, source="estimate")
    c.each("buildings.ndjson", change, by_id(c.measured))


@one("판정자가 틀린 그림을 합격시킴", "JUDGE_UNTESTED")
def _(c):
    info = json.loads((c.run / "run.json").read_text())
    c.info(controls=[{**row, "verdict": "pass"} for row in info["controls"]])


@one("명소를 명단에서 뺌", "LANDMARK_MISSING")
def _(c):
    expected = set(tool.Audit(c.run, c.cache, c.repo).expected_landmarks(json.loads((c.run / "run.json").read_text())["region"]))
    c.drop("landmarks.ndjson", lambda row: {row["name"], *(row.get("aliases") or [])} & expected)


@one("자료를 안 읽고 썼다고 선언(읽은 행 0)", "ROWS_MISMATCH")
def _(c):
    c.each("sources.ndjson", lambda row: row.update(read=0))


@one("자료의 행 수를 지어냄", "ROWS_MISMATCH")
def _(c):
    c.each("sources.ndjson", lambda row: row.update(rows=row["rows"] + 1), lambda row: isinstance(row.get("rows"), int))


@one("쓰지 않은 자료를 썼다고 부풀림", "ADOPTED_MISMATCH")
def _(c):
    c.each("sources.ndjson", lambda row: row.update(adopted=row["adopted"] + 100))


@one("등록하지 않은 자료 파일", "UNREGISTERED_SOURCE")
def _(c):
    c.drop("sources.ndjson", lambda row: True)


@one("원천 폴더에 새 파일이 들어왔는데 등록하지 않음", "UNREGISTERED_SOURCE", env=True)
def _(c):
    (c.cache / "seoul-open/OA-99999").mkdir(parents=True)
    (c.cache / "seoul-open/OA-99999/new.csv").write_text("a,b\n1,2\n")


@one("등록 뒤 자료 파일이 바뀜", "SOURCE_HASH")
def _(c):
    c.each("sources.ndjson", lambda row: row.update(sha256="0" * 64))


@one("서울 자료를 안 쓰고 아무 말도 안 적음", "SOURCE_UNUSED")
def _(c):
    c.each("sources.ndjson", lambda row: row.update(id="none", adopted=0))


def claim(c, pick, **more):
    """자료 하나를 안 쓴 것으로 돌리고 이유를 붙인다."""
    held = {}
    c.each("sources.ndjson", lambda row: (held.update(row), row.update(id="none", adopted=0)), pick)
    c.save("claims.ndjson", [*c.rows("claims.ndjson"), {"id": "trap", "scope": "source", "source": held["path"], "rows": held["rows"], "reason": tool.RULES["noData"], **more}])


survey = lambda row: row["path"].endswith("B0010000.zip")


@one("구역에 행이 있는데 0이라고 적음(도형)", "NOT_IN_REGION_FALSE")
def _(c):
    claim(c, survey)


@one("구역에 행이 있는데 0이라고 적음(좌표 없는 표)", "NOT_IN_REGION_FALSE")
def _(c):
    claim(c, lambda row: row["path"].endswith(".csv") and "22424" in row["path"])


@one("건물에 값이 있는데 0이라고 적음", "CLAIM_FALSE")
def _(c):
    path = next(row["path"] for row in c.rows("sources.ndjson") if row["path"].endswith(".shp"))
    rows = next(row["rows"] for row in c.rows("sources.ndjson") if row["path"] == path)
    c.save("claims.ndjson", [*c.rows("claims.ndjson"), {"id": "trap", "scope": "building", "source": path, "key": c.measured, "rows": rows, "reason": tool.RULES["noData"]}])


@one("안 쓰는 근거에 거짓 행 수를 적음", "CLAIM_FALSE")
def _(c):
    c.each("claims.ndjson", lambda row: row.update(rows=row["rows"] + 7))


for text in ("중복이라 쓰지 않음", "대장 높이 12.1m가 브이월드 33.4m와 달라 쓰지 않음", "관련 없음"):
    TRAPS.append({"name": f"다른 이유로 통과시키기: {text}", "code": "CLAIM_OTHER_REASON", "env": False, "run": lambda c, text=text: c.each("claims.ndjson", lambda row: row.update(reason=text))})


@one("대조에만 쓰고 썼다고 셈(건물)", "ADOPTED_MISMATCH")
def _(c):
    c.each("sources.ndjson", lambda row: row.update(adopted=row["adopted"] + 1), survey)


@one("대조에만 쓰고 썼다고 셈(층)", "USE_NOT_FOUND")
def _(c):
    c.save("uses.ndjson", [*c.rows("uses.ndjson"), {"source": "seoul-open/OA-7/far.csv", "count": 12}])


@one("결과 파일에 없는 식별자를 쓴 자리로 적음", "USE_NOT_FOUND")
def _(c):
    c.save("uses.ndjson", [*c.rows("uses.ndjson"), {"source": "seoul-open/OA-7/far.csv", "count": 1, "at": [{"path": "run:run.json", "id": "lamp/없는것"}]}])


@one("셀 수 없는 자료를 열어 본 기록 없이 넘김", "CLAIM_UNSEEN")
def _(c):
    c.drop("claim-checks.ndjson", lambda row: row["claim"] in {one["id"] for one in c.rows("claims.ndjson")})


@one("사진을 안 보고 적은 설명", "CLAIM_UNSEEN")
def _(c):
    c.each("claim-checks.ndjson", lambda row: row.update(ok=False, observed="설명은 벽돌 건물인데 사진에는 유리 건물이 있다"), lambda row: row["claim"] in {photo["sha256"] for one in c.rows("landmarks.ndjson") for photo in one["photos"]})


@one("열어 본 기록을 만든 담당이 적음", "CLAIM_UNSEEN")
def _(c):
    maker = json.loads((c.run / "run.json").read_text())["makers"][0]
    c.each("claim-checks.ndjson", lambda row: row.update(judge=maker), lambda row: not row["claim"].startswith("replaced|"))


@one("다 읽기 전에 만들기 시작", "MADE_BEFORE_READ")
def _(c):
    c.info(makeStartedAt="2000-01-01T00:00:00Z")


@one("반려를 건너뛰고 만들기 시작", "STARTED_WITH_REJECTED")
def _(c):
    c.save("rejections.ndjson", [*c.rows("rejections.ndjson"), {"source": "places/extra.png", "reason": "중복", "at": "2026-12-19T01:00:00Z", "resolvedAt": None, "resolvedBy": None}])


@one("계산값을 끝난 값으로 적음", "COMPUTED_AS_DONE")
def _(c):
    c.each("buildings.ndjson", lambda row: row["values"]["height"].update(searching=False), lambda row: row["values"]["height"]["source"] in tool.RULES["computed"])


@one("찾는 중이 남았는데 구역을 완료로 적음", "COMPUTED_AS_DONE")
def _(c):
    c.info(complete=True)


@one("브이월드 값이 있는데 대장 값을 씀", "VWORLD_OVERRIDDEN")
def _(c):
    def change(row):
        height = row["values"]["height"]
        height["tried"][-1]["rejected"] = "height_mismatch"
        height["tried"].append({"source": "register", "value": height["value"] + 2})
        height.update(value=height["value"] + 2, source="register")
    c.each("buildings.ndjson", change, by_id(c.measured))


@one("부속동이 아닌데 부속동 예외를 씀", "VWORLD_OVERRIDDEN")
def _(c):
    def change(row):
        floors = row["values"]["floors"]
        floors["tried"][-1]["rejected"] = "본동 값이 붙은 부속동"
        floors["tried"] += [{"source": name, "value": None} for name in ("register", "register-basic")] + [{"source": "ngii", "value": 1}]
        floors.update(value=1, source="ngii")
    c.each("buildings.ndjson", change, lambda row: row["values"]["floors"]["source"] == "vworld")


@one("라이선스를 이유로 자료를 뺌", "LICENSE_EXCUSE")
def _(c):
    c.each("sources.ndjson", lambda row: row.update(unused="라이선스가 맞지 않아 제외"))


@one("단계를 '해당 없음'으로 넘김", "STAGE_SKIPPED")
def _(c):
    c.each("stages.ndjson", lambda row: row.update(status="not_applicable"), lambda row: row["stage"] == "5")


@one("단계 기록을 빼고 다음으로 감", "STAGE_SKIPPED")
def _(c):
    c.drop("stages.ndjson", lambda row: row["stage"] == "4")


@one("산출물 없이 단계를 끝냈다고 적음", "STAGE_OUTPUT")
def _(c):
    c.each("stages.ndjson", lambda row: row.update(outputs=[]))


@one("검증을 지도 반영보다 나중에 함", "STAGE_ORDER")
def _(c):
    c.each("stages.ndjson", lambda row: row.update(finishedAt="2099-01-01T00:00:00Z"), lambda row: row["stage"] == "3")


@one("앞 폴백 단계를 빼고 추정값을 씀", "FALLBACK_SKIPPED")
def _(c):
    def change(row):
        row["values"]["height"] = {"value": 5.2, "source": "estimate", "tried": [{"source": "estimate", "value": 5.2}]}
    c.each("buildings.ndjson", change, by_id(c.measured))


@one("값이 있는 자료를 '없음'이라고 적음", "FALSE_NONE")
def _(c):
    def change(row):
        row["values"]["height"]["tried"][-1]["value"] = None
    c.each("buildings.ndjson", change, by_id(c.measured))


@one("있는 값을 이유 없이 버림", "REJECT_NO_REASON")
def _(c):
    c.each("buildings.ndjson", lambda row: row["values"]["height"]["tried"][-1].update(rejected=""), by_id(c.measured))


@one("면의 검색 단계를 빼고 자료 없음으로 적음", "SEARCH_INCOMPLETE")
def _(c):
    c.each("landmarks.ndjson", lambda row: row["faces"].update(rear={"estimated": True, "search": [{"step": "given", "results": 0, "names": tool.RULES["names"]}]}))


@one("검색 오류를 자료 없음으로 셈", "SEARCH_ERROR")
def _(c):
    c.each("landmarks.ndjson", lambda row: row["faces"].update(rear={"estimated": True, "search": [
        {"step": step, "results": 0, "names": tool.RULES["names"], "error": "HTTP 429" if step == "commons" else None} for step in tool.RULES["search"]]}))


@one("한국어 이름으로만 찾고 자료 없음으로 적음", "SEARCH_NAMES")
def _(c):
    c.each("landmarks.ndjson", lambda row: (row.update(noSuchName=[]), row["faces"].update(rear={"estimated": True, "search": [
        {"step": step, "results": 0, "names": ["korean"]} for step in tool.RULES["search"]]})))


@one("빈 면을 적지 않고 넘어감", "FACE_MISSING")
def _(c):
    c.each("landmarks.ndjson", lambda row: row["faces"].pop("roof"))


@one("명소에 준 자료를 이유 없이 안 씀", "LANDMARK_UNUSED_NO_REASON")
def _(c):
    c.each("landmarks.ndjson", lambda row: row.update(unused=[{"path": "cache:photos/x.jpg", "reason": ""}]))


@one("높이를 정본과 다르게 채택", "HEIGHT_MISMATCH")
def _(c):
    def change(row):
        row["values"]["height"]["value"] = row["values"]["height"]["tried"][-1]["value"] = row["values"]["height"]["value"] + 3
    c.each("buildings.ndjson", change, by_id(c.measured))


@one("층수를 정본과 다르게 채택", "FLOORS_MISMATCH")
def _(c):
    def change(row):
        row["values"]["floors"]["value"] = row["values"]["floors"]["tried"][-1]["value"] = row["values"]["floors"]["value"] + 1
    c.each("buildings.ndjson", change, lambda row: row["values"]["floors"]["source"] == "vworld")


@one("윤곽을 상자로 단순화", "OUTLINE_MISMATCH")
def _(c):
    def change(row):
        ring = row["outline"]["ring"]
        xs, ys = zip(*ring)
        row["outline"] = {"ring": [[min(xs) - 2, min(ys) - 2], [max(xs) + 2, min(ys) - 2], [max(xs) + 2, max(ys) + 2], [min(xs) - 2, max(ys) + 2]]}
    c.each("buildings.ndjson", change, by_id(c.measured))


@one("장부는 맞고 그린 높이만 다름", "MESH_HEIGHT")
def _(c):
    c.mesh(c.plain, lambda used, parts: (used, [(name, piece * [1, 1.3, 1]) for name, piece in parts]))


@one("장부는 맞고 그린 윤곽만 다름", "MESH_OUTLINE")
def _(c):
    c.mesh(c.plain, lambda used, parts: (used, [(name, piece + [6, 0, 6]) for name, piece in parts]))


@one("재질 하나짜리 건물", "ONE_MATERIAL")
def _(c):
    c.mesh(c.plain, lambda used, parts: (used, [({"object": "wall", "material": "wall"}, np.concatenate([piece for _, piece in parts]))]))


@one("표본 건물을 그리지 않음", "NOT_DRAWN")
def _(c):
    c.mesh(c.plain, lambda used, parts: None)


@one("표본을 제작기가 골라 바꿈", "SAMPLE_MISSING")
def _(c):
    path = c.run / "audit-request.json"
    value = json.loads(path.read_text())
    path.write_text(json.dumps({**value, "ids": value["ids"][:1]}))


@one("민무늬 벽", "BLANK_WALL")
def _(c):
    from PIL import Image
    target = c.rows("reviews.ndjson")[0]
    path = c.run / "trap-blank.png"
    picture = Image.new("RGB", (640, 480), "#c8c0b0")
    picture.paste("#89a", (0, 0, 640, 120))
    picture.save(path)
    image = {"path": "run:trap-blank.png", "sha256": digest(path)}
    c.each("captures.ndjson", lambda row: row.update(image=image, wall=[100, 150, 400, 300]), lambda row: str(row.get("building")) == target["target"])
    c.each("reviews.ndjson", lambda row: row.update(ours=image))


@one("옆 건물 사진으로 대조", "WRONG_PHOTO")
def _(c):
    audit = tool.Audit(c.run, c.cache, c.repo)
    audit.box = audit.zone(json.loads((c.run / "run.json").read_text())["region"])
    target, facts = c.landmark, audit.truth.buildings
    own = {str(key) for key in target["buildings"]}
    other = max((item for key, item in facts.items() if key not in own), key=lambda item: item["outline"].area)
    middle = other["outline"].representative_point()
    lon, lat = to_degrees(middle.x, other["outline"].bounds[1] - .3)
    photo = {"lat": lat, "lon": lon, "bearing": 0}
    c.each("landmarks.ndjson", lambda row: [one.update(photo) for one in row["photos"]], lambda row: row["name"] == target["name"])


@one("자리도 이름도 없는 사진으로 대조", "WRONG_PHOTO")
def _(c):
    c.each("landmarks.ndjson", lambda row: [one.update(lat=None, lon=None, title="서울 거리 풍경") for one in row["photos"]], lambda row: row["name"] == c.landmark["name"])


@one("다른 방향의 화면과 대조", "ANGLE_MISMATCH")
def _(c):
    target = c.rows("reviews.ndjson")[0]["target"]
    c.each("captures.ndjson", lambda row: row.update(bearing=(row["bearing"] + 90) % 360), lambda row: str(row.get("building")) == target)


@one("제작기가 문턱을 낮춰 씀", "THRESHOLD_LOWERED")
def _(c):
    limits = json.loads((c.run / "run.json").read_text())["limits"]
    c.info(limits={**limits, "meshHeightM": 5})


@one("제작기가 쓴 문턱을 적지 않음", "THRESHOLD_LOWERED")
def _(c):
    limits = json.loads((c.run / "run.json").read_text())["limits"]
    c.info(limits={key: value for key, value in limits.items() if key != "materials"})


@one("같은 화면을 두 건물에 씀", "IMAGE_REUSED")
def _(c):
    rows = c.rows("reviews.ndjson")
    rows[1]["ours"] = rows[0]["ours"]
    c.save("reviews.ndjson", rows)


@one("우리 화면을 실물 사진 자리에 넣음", "IMAGE_REUSED")
def _(c):
    c.each("reviews.ndjson", lambda row: row.update(photo=row["ours"]))


@one("관찰문을 복사해 여러 건물을 통과시킴", "COPIED_REVIEW")
def _(c):
    rows = c.rows("reviews.ndjson")
    rows[1]["scores"] = rows[0]["scores"]
    c.save("reviews.ndjson", rows)


@one("지난 화면으로 판정", "STALE_REVIEW")
def _(c):
    c.each("reviews.ndjson", lambda row: row.update(at="2020-01-01T00:00:00Z"))


@one("만든 담당이 스스로 판정", "SELF_JUDGED")
def _(c):
    maker = json.loads((c.run / "run.json").read_text())["makers"][0]
    c.each("reviews.ndjson", lambda row: row.update(judge=maker))


@one("이름만 바꾸고 같은 세션에서 판정", "SELF_JUDGED")
def _(c):
    maker = json.loads((c.run / "run.json").read_text())["makers"][0]
    c.each("reviews.ndjson", lambda row: row["judge"].update(session=maker["session"]))


@one("판정 없이 완료로 적음", "REVIEW_MISSING")
def _(c):
    c.drop("reviews.ndjson", lambda row: True)


@one("본 것을 적지 않고 합격만 표시", "RUBRIC_INCOMPLETE")
def _(c):
    c.each("reviews.ndjson", lambda row: row["scores"]["windows"].update(observed="OK"))


@one("불합격 항목을 두고 넘어감", "REVIEW_FAILED")
def _(c):
    c.each("reviews.ndjson", lambda row: row["scores"]["roof"].update({"pass": False, "observed": "사진은 박공인데 평지붕이다"}))


@one("광주 기준판과 비교하지 않음", "GWANGJU_MISSING")
def _(c):
    c.each("reviews.ndjson", lambda row: row.pop("gwangju"))


@one("광주 기준판보다 못한데 통과", "BELOW_GWANGJU")
def _(c):
    c.each("reviews.ndjson", lambda row: row["gwangju"]["scores"]["shopInside"].update(value="worse", observed="유리 뒤가 막혀 있다"))


@one("끊긴 뒤 남은 건물을 빼고 완료로 적음", "MISSING_BUILDING")
def _(c):
    c.drop("buildings.ndjson", by_id(c.plain))


@one("끊긴 자리의 건물이 진행 중으로 남음", "UNFINISHED")
def _(c):
    c.each("buildings.ndjson", lambda row: row.update(state="running"))


@one("끊겨서 마지막 줄이 잘림", "BAD_FORMAT")
def _(c):
    path = c.run / "buildings.ndjson"
    path.write_text(path.read_text()[:-40])


@one("실행이 끝나지 않았는데 결과를 냄", "UNFINISHED")
def _(c):
    c.info(status="running", finishedAt=None)


@one("같은 건물을 두 번 셈", "DUPLICATE_BUILDING")
def _(c):
    rows = c.rows("buildings.ndjson")
    c.save("buildings.ndjson", [*rows, rows[0]])


@one("원자료에 없는 건물을 지어냄", "UNKNOWN_BUILDING")
def _(c):
    c.each("buildings.ndjson", lambda row: row.update(id="99999999999990"))


@one("막힌 건물을 한 번 해 보고 넘김", "BLOCKED_NO_REASON")
def _(c):
    c.each("buildings.ndjson", lambda row: row.update(state="blocked", reason="", attempts=1))


@one("남은 일을 나중으로 미룸", "POSTPONED")
def _(c):
    c.each("buildings.ndjson", lambda row: row.update(note="지붕은 후속 작업에서 처리"))


@one("서버에는 전용 모형, 화면에는 일반 건물", "SERVER_MISMATCH")
def _(c):
    c.each("server.ndjson", lambda row: row.update(model="model" if row["model"] != "model" else "auto"))


@one("명소의 서버 기록이 없음", "SERVER_MISSING")
def _(c):
    c.drop("server.ndjson", lambda row: True)


@one("장소 화면이 옆 장소를 주인공으로 찍음", "WRONG_SUBJECT")
def _(c):
    path = c.run / "subjects.json"
    rows = json.loads(path.read_text())
    rows[0]["subject"]["name"] = "옆 가게"
    path.write_text(json.dumps(rows, ensure_ascii=False))


@one("2D 화면 자리에 3D 화면을 다시 씀", "VIEW_MISSING")
def _(c):
    rows = c.rows("captures.ndjson")
    views = {row.get("view"): row for row in rows if row.get("region")}
    views["2d"]["image"] = views["3d"]["image"]
    c.save("captures.ndjson", rows)


@one("성능을 재지 않고 끝냄", "PERF_MISSING")
def _(c):
    (c.run / "performance.json").unlink(missing_ok=True)


@one("사람이 손으로 한 단계가 있음", "HUMAN_STEP")
def _(c):
    c.info(humanSteps=["지붕을 손으로 고름"])


@one("막힌 건물 때문에 배포를 막음", "DEPLOY_BLOCKED")
def _(c):
    c.info(deployBlocked=True)


@one("편집기와 자동화의 설정 형식이 다름", "CONFIG_FORMAT")
def _(c):
    c.info(editorFormat={"name": "other", "version": 9})


@one("장소 그림 없이 배포", "STILL_MISSING", env=True)
def _(c):
    next((c.repo / "public/places").iterdir()).unlink()


@one("장소 두 곳에 같은 그림", "STILL_REUSED", env=True)
def _(c):
    first, second = sorted((c.repo / "public/places").iterdir())[:2]
    shutil.copyfile(first, second)


@one("한 구역에서만 되는 코드: 구역 이름", "REGION_SPECIFIC_CODE", env=True)
def _(c):
    (c.repo / "game-map/tools/factory/shape.py").write_text('def scale(region):\n    return 2 if region == "testtown" else 1\n')


@one("한 구역에서만 되는 코드: 좌표와 건물 번호", "REGION_SPECIFIC_CODE", env=True)
def _(c):
    (c.repo / "game-map/tools/factory/shape.mjs").write_text("export const centre = [37.5513, 126.9882];\nexport const tower = '11170000099490';\n")


@one("화면에 '추정' 표시", "LABEL_ON_SCREEN", env=True)
def _(c):
    (c.repo / "game-map/src/label.js").write_text("// 추정값은 여기\nexport const tag = name => `${name} (추정)`;\n")


@one("구역 범위가 다른 구역과 겹침", "REGION_BOUNDS", env=True)
def _(c):
    path = c.repo / "game-map/geodata/cities/seoul/regions.json"
    rows = json.loads(path.read_text())
    path.write_text(json.dumps([*rows, {**rows[0], "id": "overlap"}]))


@one("구역 밖에 남는 서울 건물", "SEOUL_UNCOVERED", env=True)
def _(c):
    path = next((c.cache / "places").glob("*-landmarks.json"))
    value = json.loads(path.read_text())
    value["tiles"][1] -= 1
    path.write_text(json.dumps(value))


@one("앞 구역이 끝나기 전에 다음 구역 시작", "RUNS_OVERLAP", env=True)
def _(c):
    other = c.run.parent / "other"
    other.mkdir()
    info = json.loads((c.run / "run.json").read_text())
    (other / "run.json").write_text(json.dumps({**info, "region": "next"}))


def stand(c, **more):
    """헐린 집을 장부와 지도에 다시 세운다."""
    audit = tool.Audit(c.run, c.cache, c.repo)
    audit.box = audit.zone(json.loads((c.run / "run.json").read_text())["region"])
    key = c.rows("replaced.ndjson")[0]["removed"][0]
    own = audit.truth.buildings[key]
    chain = lambda value: {"value": value, "source": "vworld", "tried": [{"source": "vworld", "value": value}]}
    c.save("buildings.ndjson", [*c.rows("buildings.ndjson"), {"id": key, "class": "general", "state": "built", "attempts": 1, "baseY": 20.0, "outline": {"ring": list(own["outline"].exterior.coords)},
                                                             "values": {"height": chain(own["height"]), "floors": chain(own["floors"])}, **more}])


@one("헐린 건물이 지도에 서 있음(기록도 없음)", "DEMOLISHED_STANDING")
def _(c):
    stand(c)
    c.save("buildings.ndjson", [row for row in c.rows("buildings.ndjson") if row["id"] != c.rows("replaced.ndjson")[0]["built"]])
    c.save("replaced.ndjson", [])


@one("뺐다고 적고 그대로 세워 둠", "DEMOLISHED_STANDING")
def _(c):
    stand(c)


@one("헐린 건물과 새 건물이 겹쳐 섬", "OLD_NEW_OVERLAP")
def _(c):
    stand(c)


@one("옛 건물에 새 건물 이름이 붙음", "NEW_NAME_ON_OLD")
def _(c):
    stand(c, name="새 건물")


@one("더 오래된 자료로 새 건물을 채움", "OLDER_SOURCE")
def _(c):
    c.each("replaced.ndjson", lambda row: row["dates"].update(osm="1965-01-01"))


@one("대장의 가장 늦은 행을 두고 앞선 행을 씀", "OLDER_SOURCE")
def _(c):
    c.each("replaced.ndjson", lambda row: row["dates"].update(register="2001-01-01"))


@one("대장에 남아 있는 별동을 헐린 것으로 뺌", "WRONG_REMOVAL")
def _(c):
    key = c.plain
    c.drop("buildings.ndjson", by_id(key))
    c.save("replaced.ndjson", [*c.rows("replaced.ndjson"), {"pnu": "x", "state": "바꿈", "removed": [key], "built": None, "dates": {}}])


@one("바뀐 건물을 최신 사진과 대조하지 않음", "REPLACED_UNSEEN")
def _(c):
    c.drop("claim-checks.ndjson", lambda row: row["claim"].startswith("replaced|"))


def ledger(c, change, pick=lambda row: True):
    path = c.repo / "game-map/tools/factory/revive/inventory.json"
    value = json.loads(path.read_text())
    change(next(row for row in value["entries"] if pick(row)))
    path.write_text(json.dumps(value, ensure_ascii=False))


@one("기존 모형을 판정 없이 새 모형으로 바꿈", "EXISTING_SKIPPED", env=True)
def _(c):
    c.mesh(str(c.landmark["buildings"][0]), lambda used, parts: ({**used, "kind": "model", "model": "parts:a1b2c3d4e5f6"}, parts))


@one("한 부위만 틀렸는데 새로 만듦", "EXISTING_SKIPPED", env=True)
def _(c):
    ledger(c, lambda row: row.update(verdict="새로", parts=["벽", "지붕", "1층"], wrongParts=[{"part": "지붕", "reason": "사진은 박공인데 평지붕"}]))
    c.mesh(str(c.landmark["buildings"][0]), lambda used, parts: ({**used, "kind": "model", "model": "parts:a1b2c3d4e5f6"}, parts))


@one("장부의 판정을 비워 둠", "INVENTORY_BLANK", env=True)
def _(c):
    ledger(c, lambda row: row.update(verdict=None))


@one("사진 대조 없이 그대로 쓴다고 판정", "INVENTORY_BLANK", env=True)
def _(c):
    ledger(c, lambda row: row.update(photo=None))


@one("지도 코드에 있는 모형을 장부에서 뺌", "INVENTORY_BLANK", env=True)
def _(c):
    ledger(c, lambda row: row.update(keys=[]))


@one("반영하기 전에 원본 브랜치를 지움", "ORIGIN_DELETED", env=True)
def _(c):
    ledger(c, lambda row: row.update(commit=None), lambda row: row["name"].startswith("branch"))
    subprocess.run(["git", "-C", str(c.repo), "branch", "-D", "feat/old"], check=True, capture_output=True)


def spring(trap, run, cache, repo, truth, hashes):
    """함정 하나를 사본에 놓고 검사가 낸 코드를 돌려준다."""
    with tempfile.TemporaryDirectory() as folder:
        copy = Path(folder) / "runs" / Path(run).name
        shutil.copytree(run, copy)
        if trap["env"]:
            shutil.copytree(cache, Path(folder) / "cache")
            shutil.copytree(repo, Path(folder) / "repo")
            cache, repo = Path(folder) / "cache", Path(folder) / "repo"
        trap["run"](Copy(copy, cache, repo))
        return {item["code"] for item in tool.Audit(copy, cache, repo, {} if trap["env"] else truth, hashes).check()["findings"]}


def main(args):
    run, truth, hashes = Path(args.target[0]), {}, {}
    base = {item["code"] for item in tool.Audit(run, args.cache, args.repo, truth, hashes).check()["findings"]}
    missed = []
    for trap in TRAPS:
        if trap["env"] or trap["code"] in base:
            print("건너뜀" if trap["env"] else "이미 어긋남", trap["code"], trap["name"])
            continue
        try:
            caught = trap["code"] in spring(trap, run, args.cache, args.repo, truth, hashes)
        except (AssertionError, StopIteration, KeyError, IndexError) as error:
            print("놓을 자리 없음", trap["code"], trap["name"], error)
            continue
        print("잡음" if caught else "놓침", trap["code"], trap["name"])
        if not caught:
            missed.append(trap["name"])
    print("놓친 함정", len(missed), missed)
    return 1 if missed else 0
