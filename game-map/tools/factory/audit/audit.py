# 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
"""제작기 실행 결과를 원자료와 실제 그림에서 다시 확인한다. 제작기의 검증 코드는 부르지 않는다.

  audit.py zone --zone <구역> --run <번호>  모듈 파일을 모아 표본 고르기, 지도 장면 재기, 검사를 한 번에 하고 F/audit/<구역>.json을 쓴다(끝까지 돌면 0)
  audit.py sample <실행 폴더>        제작이 끝난 뒤 다시 잴 건물을 무작위로 고른다(audit-request.json)
  audit.py check <실행 폴더>         요구 목록 전체를 검사하고 <실행 폴더>/audit.json을 쓴다
  audit.py traps <실행 폴더>         실행 결과의 사본을 일부러 망가뜨려 검사가 잡는지 본다
  audit.py recompute --region <id>   지금 지도에 들어간 건물을 원자료에서 다시 계산한 값과 비교한다(--drawn은 화면의 메시까지)
  audit.py sheet <실행 폴더> <건물>  실물 사진, 우리 화면, 광주 기준 그림을 나란히 붙이고 판정 양식을 만든다
  audit.py count <파일>              자료 파일의 행 수
  audit.py requirements              요구 목록

종료 코드: 0 전부 통과, 1 어긋난 것이 있음, 2 검사를 끝내지 못함(zone은 0 끝까지 돎, 1 프로그램이 깨짐). 배포 절차와 연결하지 않는다."""
import argparse
from collections import Counter, defaultdict
from datetime import datetime, timezone
from fnmatch import fnmatch
import gzip
import hashlib
import io
import json
from math import cos, radians, sin
from pathlib import Path
import random
import re
import secrets
import subprocess
import sys
import tokenize

from PIL import Image, ImageDraw, ImageFont, UnidentifiedImageError
from shapely import box as shapely_box, make_valid, union_all
from shapely.geometry import LineString, Point, Polygon
from shapely.strtree import STRtree

from count import Area, rows_in
import drawn
from raw import NGII, REGISTER, VWORLD, Raw, annex, count_rows, covered, day, demolished, digest, grid_box, kept_row, outside, replaced_signs, settle, tiles_box, to_degrees, to_grid

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[3]
read = lambda path: json.loads(Path(path).read_text(encoding="utf-8"))
RULES, LIMITS, REQUIREMENTS, RUBRIC = (read(HERE / f"{name}.json") for name in ("rules", "thresholds", "requirements", "rubric"))
limit = lambda name: LIMITS[name]["value"]
OF_CODE = {code: item["id"] for item in REQUIREMENTS for code in item["codes"]}
LICENSE = re.compile("라이선스|라이센스|저작권|이용허락|이용 조건|공공누리|licen[sc]e", re.I)
LATER = re.compile("나중에|후속|범위 밖|추후|다음에|차후|TODO|later", re.I)
EMPTY = re.compile(r"^\W*(없음|미확인|해당 없음|n/?a|todo|pass|ok|-)?\W*$", re.I)


def stamp(text):
    try:
        value = datetime.fromisoformat(str(text).replace("Z", "+00:00"))
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def told(text):
    return isinstance(text, str) and len(text.strip()) >= 4 and not EMPTY.match(text)


class Audit:
    def __init__(self, run, cache, repo=REPO, truth=None, hashes=None):
        self.run, self.cache, self.repo = Path(run), Path(cache), Path(repo)
        self.findings, self.known, self.hashes = [], truth if truth is not None else {}, hashes if hashes is not None else {}

    def fail(self, code, target="", detail=""):
        self.findings.append({"requirement": OF_CODE[code], "code": code, "target": str(target), "detail": str(detail)[:300]})

    # ---- 읽기
    def rows(self, name, code="BAD_FORMAT"):
        path = self.run / name
        if not path.is_file():
            self.fail(code, name, "파일이 없다")
            return []
        found = []
        for number, line in enumerate(path.read_text(encoding="utf-8", errors="replace").splitlines(), 1):
            try:
                value = json.loads(line)
                if not isinstance(value, dict):
                    raise ValueError
                found.append(value)
            except ValueError:
                self.fail("BAD_FORMAT", f"{name}:{number}", "잘렸거나 JSON이 아니다")
        return found

    def document(self, name, code="BAD_FORMAT"):
        try:
            return read(self.run / name)
        except (OSError, ValueError) as error:
            self.fail(code, name, type(error).__name__)
            return None

    def where(self, reference):
        """'run:', 'repo:', 'cache:'로 시작하는 파일 자리."""
        root, _, name = str(reference).partition(":")
        base = {"run": self.run, "repo": self.repo, "cache": self.cache}.get(root)
        return base / name if base and name else None

    def sha(self, path):
        stat = path.stat()
        key = str(path), stat.st_size, stat.st_mtime_ns
        if key not in self.hashes:
            self.hashes[key] = digest(path)
        return self.hashes[key]

    def image(self, reference):
        path = self.where((reference or {}).get("path"))
        if not path or not path.is_file() or self.sha(path) != reference.get("sha256"):
            return None
        try:
            with Image.open(path) as picture:
                picture = picture.convert("L")
                small = picture.resize((9, 8)).tobytes()
                mark = sum((small[r * 9 + c] > small[r * 9 + c + 1]) << (r * 8 + c) for r in range(8) for c in range(8))
                low, high = picture.getextrema()
                return {"sha256": reference["sha256"], "mark": mark, "flat": high - low < 12}
        except (UnidentifiedImageError, OSError):
            return None

    @property
    def truth(self):
        if self.box not in self.known:
            self.known[self.box] = Raw(self.cache, self.box)
        return self.known[self.box]

    def zone(self, region):
        """구역의 상자(EPSG:5186). 명소 근거표의 조각 범위를 쓰고, 없으면 구역 목록의 경위도 범위를 쓴다."""
        path = self.cache / f"places/{region}-landmarks.json"
        if path.is_file() and read(path).get("tiles"):
            return tiles_box(*read(path)["tiles"])
        found = next((item for item in self.regions if item["id"] == region), None)
        return grid_box(found["bbox"]) if found else None

    @property
    def regions(self):
        path = self.repo / f"game-map/geodata/cities/{RULES['city']}/regions.json"
        return read(path) if path.is_file() else []

    # ---- 전체
    def check(self):
        self.info = self.document("run.json") or {}
        self.region = self.info.get("region")
        self.box = self.zone(self.region)
        if not self.box:
            self.fail("REGION_BOUNDS", self.region, "구역 목록과 명소 근거표에 범위가 없다")
            return self.report()
        self.buildings = self.rows("buildings.ndjson")
        self.landmarks = self.rows("landmarks.ndjson")
        self.captures = self.rows("captures.ndjson", "VIEW_MISSING")
        self.claims = self.rows("claims.ndjson")
        self.replaced = self.rows("replaced.ndjson")
        for step in (self.run_record, self.bounds, self.region_data, self.sources, self.no_data, self.values, self.replacements, self.landmark_list, self.meshes,
                     self.stages, self.places, self.performance, self.reviews, self.controls, self.coverage, self.existing, self.server, self.reasons, self.limits, self.code):
            step()
        return self.report()

    def report(self):
        failed = Counter(item["requirement"] for item in self.findings)
        return {"run": self.info.get("id"), "region": self.region, "at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "passed": not self.findings,
                "summary": [{"id": item["id"], "title": item["title"], "findings": failed[item["id"]],
                             "how": "자동·눈" if item["codes"] and "eyes" in item else "자동" if item["codes"] else "눈"} for item in REQUIREMENTS],
                "unread": {name: sorted(keys) for name, keys in getattr(self, "unread", {}).items()}, "findings": self.findings}

    def run_record(self):
        info = self.info
        if info.get("status") != "done" or not stamp(info.get("finishedAt")):
            self.fail("UNFINISHED", "run", f"status {info.get('status')} finishedAt {info.get('finishedAt')}")
        if not isinstance(info.get("command"), str) or not info["command"].strip() or "\n" in info["command"].strip() or info.get("humanSteps") != []:
            self.fail("HUMAN_STEP", "run", f"명령 {info.get('command')!r} 사람 단계 {info.get('humanSteps')!r}")
        if info.get("deployBlocked") is not False:
            self.fail("DEPLOY_BLOCKED", "run", info.get("deployBlocked"))
        formats = {json.dumps(info.get(key), sort_keys=True) for key in ("configFormat", "editorFormat")}
        if len(formats) != 1 or not (info.get("configFormat") or {}).get("name"):
            self.fail("CONFIG_FORMAT", "run", formats)
        span = lambda item: (stamp(item.get("startedAt")), stamp(item.get("finishedAt")) or datetime.max.replace(tzinfo=timezone.utc))
        for other in sorted(self.run.parent.glob("*/run.json")):
            if other.parent.resolve() == self.run.resolve():
                continue
            try:
                item = read(other)
            except ValueError:
                continue
            (a, b), (c, d) = span(info), span(item)
            if item.get("region") != self.region and a and c and a < d and c < b:
                self.fail("RUNS_OVERLAP", item.get("region"), other.parent.name)

    # ---- 구역 절차
    def bounds(self):
        mine = next((item for item in self.regions if item["id"] == self.region), None)
        if not mine:
            return self.fail("REGION_BOUNDS", self.region, "구역 목록에 없다")
        west, south, east, north = mine["bbox"]
        for item in self.regions:
            a, b, c, d = item["bbox"]
            if item["id"] != self.region and west < c and a < east and south < d and b < north:
                self.fail("REGION_BOUNDS", item["id"], "범위가 겹친다")
        for place in self.place_list():
            if not (west - .0091 <= place["longitude"] <= east + .0091 and south - .0072 <= place["latitude"] <= north + .0072):
                self.fail("REGION_BOUNDS", place["name"], "범위와 둘레 800m 밖")

    def place_list(self):
        path = self.repo / f"db/places/{RULES['city']}/{self.region}.json"
        return read(path)["places"] if path.is_file() else []

    def region_data(self):
        base = self.repo / f"game-map/public/cities/{RULES['city']}"
        for kind in ("data", "rings"):
            path = base / kind / str(self.region) / "manifest.json"
            if not path.is_file():
                self.fail("REGION_DATA", f"{kind}/{self.region}", "목록 파일이 없다")
                continue
            for name, layer in (read(path).get("layers") or {}).items():
                file = path.parent / layer["file"]
                if not file.is_file() or self.sha(file) != layer["sha256"]:
                    self.fail("REGION_DATA", name, "층 파일이 없거나 해시가 다르다")
                elif file.stat().st_size > limit("layerBytes"):
                    self.fail("REGION_DATA", name, f"{file.stat().st_size}B")

    def stages(self):
        by_name, last = {item.get("stage"): item for item in self.rows("stages.ndjson", "STAGE_SKIPPED")}, None
        for name in RULES["stages"]:
            item = by_name.get(name)
            if not item or item.get("status") != "done":
                code = "UNFINISHED" if item and item.get("status") in ("running", "pending", "partial", "interrupted") else "STAGE_SKIPPED"
                self.fail(code, name, item.get("status") if item else "기록이 없다")
                continue
            finished = stamp(item.get("finishedAt"))
            if not finished or last and finished < last:
                self.fail("STAGE_ORDER", name, item.get("finishedAt"))
            last = finished or last
            if not item.get("outputs"):
                self.fail("STAGE_OUTPUT", name, "산출물이 없다")
            for output in item.get("outputs") or []:
                path = self.where(output.get("path"))
                if not path or not path.is_file() or self.sha(path) != output.get("sha256"):
                    self.fail("STAGE_OUTPUT", name, output.get("path"))
        views, seen = {item.get("view"): item for item in self.captures if item.get("region") == self.region}, set()
        for name in RULES["views"]:
            found = self.image(views.get(name, {}).get("image"))
            if not found or found["flat"] or found["sha256"] in seen:
                self.fail("VIEW_MISSING", name, "그림이 없거나 비었거나 다른 화면과 같다")
            else:
                seen.add(found["sha256"])

    def places(self):
        subjects = {}
        try:
            subjects = {item["picture"]: item for item in read(self.run / "subjects.json")}
        except (OSError, ValueError, KeyError, TypeError):
            self.fail("SUBJECT_MISSING", "subjects.json", "읽을 수 없다")
        plain = lambda name: re.sub(r"[\s·().,\-]", "", name or "")
        used = {}
        for place in self.place_list():
            record = place.get("osm") or place["record"]
            mark = "-" + hashlib.sha1(record.encode()).hexdigest()[:10] if re.search(r"[^\x00-\x7f]", record) else ""
            file = f"{RULES['city']}-" + re.sub(r"[^A-Za-z0-9_]", "-", record) + mark + ".webp"
            row = subjects.get(file)
            if not row:
                self.fail("SUBJECT_MISSING", place["name"], file)
            elif row.get("errors") or not (row.get("subject") or {}).get("kind") or plain(row["subject"].get("name")) != plain(place["name"]):
                self.fail("WRONG_SUBJECT", place["name"], json.dumps([row.get("subject"), row.get("errors")], ensure_ascii=False))
            path = self.repo / "public/places" / file
            if not path.is_file():
                self.fail("STILL_MISSING", place["name"], file)
            elif used.setdefault(self.sha(path), file) != file:
                self.fail("STILL_REUSED", place["name"], used[self.sha(path)])

    def performance(self):
        data = self.document("performance.json", "PERF_MISSING") or {}
        rows = data.get("runs") or []
        if not rows and data:
            self.fail("PERF_MISSING", "performance.json", "측정값이 없다")
        for row in rows:
            for key, name in (("openMs", "openMs"), ("gzipBytes", "gzipBytes"), ("initialP95", "frameP95"), ("settledP95", "frameP95")):
                value = row.get(key)
                if not isinstance(value, (int, float)) or value <= 0:
                    self.fail("PERF_MISSING", row.get("view"), key)
                elif value > limit(name):
                    self.fail("PERF_LIMIT", row.get("view"), f"{key} {value}")

    # ---- 자료
    def sources(self):
        rows, listed = self.rows("sources.ndjson"), {}
        for item in rows:
            listed[item.get("path")] = item
        cited = Counter()
        for item in self.buildings:
            for value in (item.get("values") or {}).values():
                cited[value.get("source")] += 1
            for name in item.get("uses") or []:
                cited[name] += 1
        for item in self.landmarks:
            for name in item.get("uses") or []:
                cited[name] += 1
        for item in self.rows("uses.ndjson"):
            # 건물 값은 위에서 직접 셌다. 층과 시설은 결과 파일에 그 식별자가 정말 있을 때만 쓴 것으로 센다.
            places = item.get("at") or []
            for spot in places[:3]:
                path = self.where(spot.get("path"))
                text = (gzip.decompress(path.read_bytes()) if path.suffix == ".gz" else path.read_bytes()).decode("utf-8", "replace") if path and path.is_file() else ""
                if not spot.get("id") or json.dumps(str(spot["id"]), ensure_ascii=False) not in text:
                    self.fail("USE_NOT_FOUND", item.get("source"), spot)
                    places = []
                    break
            if places:
                cited[item.get("source")] += item.get("count", 0)
            elif item.get("count") and not item.get("at"):
                self.fail("USE_NOT_FOUND", item.get("source"), f"{item['count']}건을 썼다는데 들어간 자리가 없다")
        files = [path for path in sorted(self.cache.rglob("*")) if path.is_file() and "factory" not in path.relative_to(self.cache).parts[:1]
                 and not any(fnmatch(path.name, name) for name in RULES["notData"])]
        for path in files:
            name = path.relative_to(self.cache).as_posix()
            item = listed.get(name)
            if not item:
                self.fail("UNREGISTERED_SOURCE", name)
                continue
            if self.sha(path) != item.get("sha256"):
                self.fail("SOURCE_HASH", name)
            key = "rows", self.sha(path)
            if key not in self.hashes:
                self.hashes[key] = count_rows(path)
            counted = self.hashes[key]
            if not item.get("read") or counted is not None and item.get("rows") != counted:
                self.fail("ROWS_MISMATCH", name, f"적은 행 {item.get('rows')} 읽은 행 {item.get('read')} 센 행 {counted}")
            adopted = item.get("adopted")
            if adopted != cited.get(item.get("id"), 0):
                self.fail("ADOPTED_MISMATCH", name, f"적은 수 {adopted} 인용 {cited.get(item.get('id'), 0)}")
            if not cited.get(item.get("id")):
                if not any(claim.get("scope") == "source" and claim.get("source") == name for claim in self.claims):
                    self.fail("SOURCE_UNUSED", name, "결과에 들어간 값이 없고 이유도 없다")

    def no_data(self):
        """'참고할 데이터 없음'을 전부 다시 센다. 틀린 자료는 self.unread에 모아 다시 읽게 한다."""
        self.unread, facts = {}, self.truth.buildings
        names = [{item["lot"].split()[0] for item in facts.values() if item["lot"]}, {item["lot"] for item in facts.values()}, {row["road"] for rows in self.truth.register.values() for row in rows},
                 {item["district"] for item in facts.values()}]
        checks = {item.get("claim"): item for item in self.rows("claim-checks.ndjson")}
        hands = {str(maker.get(part)) for maker in self.info.get("makers") or [] for part in ("agent", "session")} | {"None", ""}
        def wrong(claim, code, detail):
            self.fail(code, claim.get("key") or claim.get("source"), detail)
            self.unread.setdefault(str(claim.get("source")), set()).update([claim["key"]] if claim.get("key") else [])
        def opened(name):
            check = checks.get(name) or {}
            judge = check.get("judge") or {}
            return check.get("ok") is True and told(check.get("observed")) and not {str(judge.get("agent")), str(judge.get("session"))} & hands
        for claim in self.claims:
            path, key = self.cache / str(claim.get("source")), claim.get("key")
            if claim.get("reason") != RULES["noData"]:
                wrong(claim, "CLAIM_OTHER_REASON", claim.get("reason"))
                continue
            if not path.is_file() or key and key not in facts:
                wrong(claim, "CLAIM_FALSE", "자료 파일이나 건물이 없다")
                continue
            mark = "rows", self.sha(path)
            if mark not in self.hashes:
                self.hashes[mark] = count_rows(path)
            if not claim.get("rows") or self.hashes[mark] is not None and claim["rows"] != self.hashes[mark]:
                wrong(claim, "CLAIM_FALSE", f"적은 행 {claim.get('rows')}, 센 행 {self.hashes[mark]}")
            count, how = self.near(path, key, names)
            if count:
                wrong(claim, "CLAIM_FALSE" if key else "NOT_IN_REGION_FALSE", f"0이라고 적었지만 {count}행({how})")
            elif count is None and not opened(claim.get("id")):
                wrong(claim, "CLAIM_UNSEEN", f"{how}. 다른 담당이 열어 본 기록이 없다")
        for item in self.landmarks:
            for photo in item.get("photos") or []:
                if photo.get("seen") is not None and not opened(photo.get("sha256")):
                    self.fail("CLAIM_UNSEEN", item.get("name"), f"사진 설명 확인 없음: {photo['seen']}")
        done, began = stamp(self.info.get("readFinishedAt")), stamp(self.info.get("makeStartedAt"))
        if not done or not began or began < done:
            self.fail("MADE_BEFORE_READ", "run", f"읽기 끝 {self.info.get('readFinishedAt')}, 만들기 시작 {self.info.get('makeStartedAt')}")
        rejected = {item.get("source"): item for item in self.rows("rejections.ndjson")}
        for name, item in rejected.items():
            solved = stamp(item.get("resolvedAt"))
            if item.get("resolvedBy") != "used" or not solved or not began or solved > began:
                self.fail("STARTED_WITH_REJECTED", name, f"반려 뒤 처리 {item.get('resolvedBy')} {item.get('resolvedAt')}")
        for name in sorted(set(self.unread) - set(rejected)):
            self.fail("STARTED_WITH_REJECTED", name, "반려돼야 할 자료인데 반려 기록 없이 만들었다")

    def near(self, path, key, names):
        """자료에서 구역이나 한 건물에 걸리는 행 수와 센 방법."""
        mark = "near", self.sha(path), key or self.box
        if mark not in self.hashes:
            group = next((name for name, pattern in (("vworld", VWORLD), ("register", REGISTER), ("ngii", NGII)) if path.match(pattern)), None)
            if key and group:
                found = self.truth.facts(key)[group]
                self.hashes[mark] = sum(1 for value in found.values() if value), f"{group} {found}"
            elif key:
                item = self.truth.buildings[key]
                count, how = rows_in(path, Area(item["outline"].buffer(3), [item["lot"].split()[0]] if item["lot"] else [], [item["lot"]]))
                self.hashes[mark] = (0 if how == "동 이름" else count), how  # 같은 동의 다른 지번은 이 건물이 아니다.
            else:
                self.hashes[mark] = rows_in(path, Area(shapely_box(*self.box), *names))
        return self.hashes[mark]

    # ---- 건물 값
    def values(self):
        self.by_id = {str(item.get("id")): item for item in self.buildings}
        facts, seen, rejected = self.truth.buildings, Counter(str(item.get("id")) for item in self.buildings), set()
        shapes = self.shapes = {str(item.get("id")): self.outline(item) for item in self.buildings}
        removed = {key for row in self.replaced for key in row.get("removed") or []}
        drawn_tree = STRtree([shape for shape in shapes.values() if shape is not None])
        for key, item in facts.items():
            # 겹쳐 등록된 도형은 큰 쪽 하나로, 새로 지은 건물은 OpenStreetMap 윤곽으로 그린다. 남은 윤곽이 절반 넘게 덮으면 빠뜨린 것이 아니다.
            if item["inside"] and not seen[key] and key not in removed and not covered(item["outline"], drawn_tree):
                self.fail("MISSING_BUILDING", key, item["name"] or item["use"])
        for key, count in seen.items():
            if count > 1:
                self.fail("DUPLICATE_BUILDING", key, count)
        for item in self.buildings:
            key, state = str(item.get("id")), item.get("state")
            if state == "blocked":
                if not told(item.get("reason")) or (item.get("attempts") or 0) < limit("blockedAttempts"):
                    self.fail("BLOCKED_NO_REASON", key, f"{item.get('reason')} 시도 {item.get('attempts')}")
            elif state != "built":
                self.fail("UNFINISHED", key, state)
            if key not in facts:
                if not re.fullmatch(r"(osm/\w+|ngii)/\w+", key) or not told(item.get("reason")):
                    self.fail("UNKNOWN_BUILDING", key)
                continue
            mine, theirs = shapes[key], facts[key]["outline"]
            ratio = mine.intersection(theirs).area / mine.union(theirs).area if mine is not None else 0
            if ratio < limit("outlineOverlap"):
                self.fail("OUTLINE_MISMATCH", key, f"겹침 {ratio:.3f}")
            own = self.truth.facts(key)
            for field, code in (("height", "HEIGHT_MISMATCH"), ("floors", "FLOORS_MISMATCH")):
                value = (item.get("values") or {}).get(field) or {}
                self.vworld_first(key, field, value, own)
                if self.value(key, field, code, value, own):
                    rejected.add(key)
        left = sum(1 for item in self.buildings for value in (item.get("values") or {}).values() if value.get("searching"))
        if left and self.info.get("complete") is not False:
            self.fail("COMPUTED_AS_DONE", "run", f"찾는 중 {left}건이 남았는데 완료로 적었다")
        if len(rejected) > max(1, limit("rejectShare") * len(self.buildings)):
            self.fail("REJECT_MANY", "buildings", f"{len(rejected)}/{len(self.buildings)}")

    @staticmethod
    def outline(item):
        try:
            rings = item["outline"].get("rings") or [item["outline"]["ring"]]
            return union_all([make_valid(Polygon(ring)) for ring in rings]).difference(union_all([make_valid(Polygon(hole)) for hole in item["outline"].get("holes") or []]))
        except (KeyError, TypeError, ValueError, AttributeError):
            return None

    def vworld_first(self, key, field, value, own):
        """브이월드에 값이 있으면 브이월드다. 다른 값을 쓴 건물은 부속동 예외인지 윤곽과 수치지도로 확인한다."""
        want = own["vworld"][field]
        if not want or value.get("source") == "vworld" and self.same(key, field, "vworld", value.get("value"), want):
            return
        if annex(self.truth, key, field):
            return
        rejected = any(item.get("source") == "vworld" and item.get("rejected") for item in value.get("tried") or [])
        big = any(other != key and self.truth.buildings[other][field] == want for other in self.truth.mates[self.truth.buildings[key]["pnu"]])
        self.fail("ANNEX_FALSE" if rejected and big else "VWORLD_OVERRIDDEN", key, f"{field} 브이월드 {want}, 쓴 값 {value.get('source')} {value.get('value')}, 대장 {own['register']}, 수치지도 {own['ngii']['floors']}층")

    def value(self, key, field, code, value, own):
        """한 값의 폴백 기록을 본다. 있는 값을 버렸으면 True."""
        source, tried, order = value.get("source"), value.get("tried") or [], RULES["order"][field]
        names, threw = [item.get("source") for item in tried], False
        before = order[:order.index(source)] if source in order else order[:-1]
        if value.get("searching"):
            before = [name for name in before if name not in ("new-public", "photo", "street")]  # 찾는 중인 값은 새 공개 자료와 사진 단계가 남아 있다.
        places = [names.index(name) if name in names else -1 for name in [*before, source]]
        if -1 in places or places != sorted(places):
            self.fail("FALLBACK_SKIPPED", key, f"{field} {source} 앞에 찾아본 것 {names}")
        passed = False
        for item in tried:
            name, claimed, actual = item.get("source"), item.get("value"), own.get(item.get("source"), {}).get(field)
            if claimed in (None, 0):
                if actual:
                    self.fail("FALSE_NONE", key, f"{field} {name}에 {actual}")
            elif name == "neighbour":
                refs = [one.removeprefix("gis_buildings/") for one in str(item.get("ref")).split(",")]
                theirs = [found.get(field) for ref in refs if ref in self.truth.buildings for found in self.truth.facts(ref).values() if isinstance(found, dict)]
                theirs += [value["value"] for ref in refs for value in [(self.by_id.get(ref, {}).get("values") or {}).get(field) or {}] if value.get("source") not in (None, "neighbour", *RULES["computed"])]
                if not any(near(claimed, one) for one in theirs):
                    self.fail(code, key, f"이웃 {item.get('ref')}에 없는 값 {claimed}")
            elif name in own and not self.same(key, field, name, claimed, actual):
                self.fail(code, key, f"{name} 값 {actual}, 적은 값 {claimed}")
            if name == source and item.get("rejected") is None:
                passed = True  # 채택한 뒤의 줄은 버린 값이 아니라 대조 기록이다.
            if claimed and item.get("rejected") is not None and not passed:
                threw = True
                if re.match(r"^(V|T)\d|.*(메시|모형|그린 모양|검증)", str(item["rejected"])):
                    self.fail("FITTED_TO_MESH", key, f"{field} {name} {claimed}: {item['rejected']}")
                if not told(item["rejected"]):
                    self.fail("REJECT_NO_REASON", key, f"{field} {name}")
        if source in RULES["computed"] and value.get("searching") is not True:
            self.fail("COMPUTED_AS_DONE", key, f"{field} {source} {value.get('value')}")
        chosen = next((item for item in tried if item.get("value") and item.get("rejected") is None), {})
        if chosen.get("source") != source or not near(chosen.get("value"), value.get("value")) or not value.get("value"):
            self.fail(code, key, f"채택 {source} {value.get('value')}, 처음 얻은 값 {chosen.get('source')} {chosen.get('value')}")
        return threw

    def same(self, key, field, name, claimed, actual):
        if not isinstance(claimed, (int, float)):
            return False
        if actual:
            return abs(claimed - actual) <= (limit("heightM") if field == "height" else 0)
        # 같은 건물로 묶는 근거가 검수 도구보다 넉넉한 경우: 값이 그 필지의 대장이나 절반 넘게 겹친 수치지도 건물에 실제로 있어야 한다.
        if name == "register":
            return any(abs(row[field] - claimed) <= limit("heightM") for row in self.truth.register.get(self.truth.buildings[key]["pnu"], []))
        if name == "ngii" and field == "floors":
            floors, ratio = self.truth.overlap(self.truth.buildings[key]["outline"])
            return ratio >= .5 and floors == claimed
        return False

    def replacements(self):
        """헐린 건물. 제작기의 명단을 믿지 않고 모든 브이월드 건물을 대장·수치지도·OpenStreetMap에서 다시 본다."""
        facts, rows = self.truth.buildings, {str(item.get("id")): item for item in self.buildings}
        open_ones = {key for row in self.replaced if row.get("state") == "찾는 중" for key in row.get("removed") or []}
        taken = {key: row for row in self.replaced if row.get("state") != "찾는 중" for key in row.get("removed") or []}
        for key in rows.keys() & facts.keys():
            signs = replaced_signs(self.truth, key)
            if key in taken or demolished(signs) and key not in open_ones:
                self.fail("DEMOLISHED_STANDING", key, f"{facts[key]['lot']} {facts[key]['floors']}층 {facts[key]['approved']} {sorted(signs)}")
            name = ((rows[key].get("values") or {}).get("name") or {}).get("value") or rows[key].get("name")
            if name and (key in taken or demolished(signs)) and re.sub(r"\s", "", name) != re.sub(r"\s", "", facts[key]["name"]):
                self.fail("NEW_NAME_ON_OLD", key, f"브이월드 {facts[key]['name']!r}, 붙은 이름 {name!r}")
        names = [key for key, shape in self.shapes.items() if shape is not None and shape.area]
        tree = STRtree([self.shapes[key] for key in names])
        for key in names:
            if key not in facts:
                for index in tree.query(self.shapes[key], predicate="intersects"):
                    other = names[index]
                    if other != key and (other in facts or other < key) and self.shapes[key].intersection(self.shapes[other]).area > .2 * min(self.shapes[key].area, self.shapes[other].area):
                        self.fail("OLD_NEW_OVERLAP", key, f"{other}와 겹침")
        checks = {item.get("claim"): item for item in self.rows("claim-checks.ndjson")}
        hands = {str(maker.get(part)) for maker in self.info.get("makers") or [] for part in ("agent", "session")} | {"None", ""}
        def looked(row):
            check = checks.get(f"replaced|{row.get('pnu')}") or {}
            judge = check.get("judge") or {}
            return check.get("ok") is True and told(check.get("observed")) and not {str(judge.get("agent")), str(judge.get("session"))} & hands
        done = [row for row in self.replaced if row.get("state") != "찾는 중"]
        for row in done:
            removed = [key for key in row.get("removed") or [] if key in facts]
            old = max((day(facts[key]["approved"]) for key in removed), default="")
            for name, date in (row.get("dates") or {}).items():
                if date and str(date)[:10] <= old[:len(str(date)[:10])] and old:
                    self.fail("OLDER_SOURCE", row.get("pnu"), f"{name} {date}, 브이월드 {old}")
            standing = rows.get(str(row.get("built"))) or {}
            for field, code in (("height", "HEIGHT_MISMATCH"), ("floors", "FLOORS_MISMATCH")):
                value = (standing.get("values") or {}).get(field) or {}
                if value.get("source") == "register" and not any(near(value.get("value"), one[field]) for one in self.truth.register.get(row.get("pnu"), [])):
                    self.fail(code, row.get("built"), f"대장에 없는 값 {value.get('value')}")
            latest = max((one["approved"] for one in self.truth.register.get(row.get("pnu"), [])), default="")
            if (row.get("dates") or {}).get("register") and day(row["dates"]["register"]) < latest:
                self.fail("OLDER_SOURCE", row.get("pnu"), f"대장에 더 늦은 행이 있다 {latest}")
            # 준공일이 없는 도형은 자료만으로 헐렸는지 모른다. 같은 필지에서 함께 헐린 건물이 있으면 받아들인다.
            together = any(demolished(replaced_signs(self.truth, key)) for key in removed)
            for key in removed:
                if kept_row(self.truth, key) or not demolished(replaced_signs(self.truth, key)) and not looked(row) and (facts[key]["approved"] or not together):
                    self.fail("WRONG_REMOVAL", key, f"{facts[key]['floors']}층 {facts[key]['approved']}, 대장 {[(one['floors'], one['approved']) for one in self.truth.register.get(facts[key]['pnu'], [])][:3]}")
        seed = read(self.run / "audit-request.json")["seed"] if (self.run / "audit-request.json").is_file() else "표본 없음"
        for row in random.Random("헐림" + seed).sample(done, min(len(done), int(limit("replacedSample")))):
            if not looked(row):
                self.fail("REPLACED_UNSEEN", row.get("pnu"), "최신 사진과 대조한 기록이 없다")

    # ---- 명소
    def expected_landmarks(self, region=None):
        west, south, east, north = self.zone(region or self.region)
        def inside(lon, lat):
            x, y = to_grid(lon, lat)
            return west <= x <= east and south <= y <= north
        found = {}
        for path in sorted(self.cache.glob("places/*-landmarks.json")):
            for item in read(path).get("landmarks", []):
                if item.get("lonlat") and inside(*item["lonlat"]):
                    found.setdefault(item["name"], path.name)
        path = self.repo / f"game-map/geodata/closeups/{region or self.region}.json"
        for item in read(path) if path.is_file() else []:
            if inside(item["lon"], item["lat"]):
                found.setdefault(item["name"], path.name)
        return found

    def landmark_list(self):
        # '서울시청 · 서울도서관', '스프링(청계광장)'처럼 묶어 적은 이름은 나눠서 본다. '광화문 월대'는 '광화문'이 아니다.
        split = lambda name: {re.sub(r"\s", "", part).lower() for part in [name or "", *re.split(r"[·()]", name or "")]} - {""}
        names = {part for item in self.landmarks for name in [item.get("name"), *(item.get("aliases") or [])] for part in split(name)}
        for name, origin in self.expected_landmarks().items():
            if re.sub(r"\s", "", name).lower() not in names:
                self.fail("LANDMARK_MISSING", name, origin)
        for item in self.landmarks:
            name, faces = item.get("name"), item.get("faces") or {}
            photos = {photo.get("sha256") for photo in item.get("photos") or []}
            for face in RULES["faces"]:
                state = faces.get(face) or {}
                if state.get("photos") and set(state["photos"]) <= photos:
                    continue
                if not state.get("estimated"):
                    self.fail("FACE_MISSING", name, face)
                    continue
                searched = state.get("search") or []
                steps = [row.get("step") for row in searched if isinstance(row.get("results"), int)]
                lacking = [step for step in RULES["search"] if step not in steps]
                if lacking or [RULES["search"].index(step) for step in steps if step in RULES["search"]] != sorted(RULES["search"].index(step) for step in steps if step in RULES["search"]):
                    self.fail("SEARCH_INCOMPLETE", name, f"{face} {lacking}")
                if any(row.get("error") for row in searched):
                    self.fail("SEARCH_ERROR", name, face)
                tried = {kind for row in searched for kind in row.get("names") or []}
                if not set(RULES["names"]) <= tried | set(item.get("noSuchName") or []):
                    self.fail("SEARCH_NAMES", name, f"{face} {sorted(set(RULES['names']) - tried)}")
            for unused in item.get("unused") or []:
                if not told(unused.get("reason")):
                    self.fail("LANDMARK_UNUSED_NO_REASON", name, unused.get("path"))

    # ---- 실제로 그린 것
    def sample(self):
        """제작이 끝난 뒤에 고른 표본. 검수 폴더의 사본과 다르면 다시 고른 것으로 본다."""
        path, kept = self.run / "audit-request.json", self.cache / "factory/audit/requests" / f"{self.info.get('id')}.json"
        if not path.is_file() or not kept.is_file() or path.read_bytes() != kept.read_bytes():
            self.fail("SAMPLE_MISSING", "audit-request.json", "표본 요청이 없거나 검수 쪽 사본과 다르다")
            return [], []
        request = read(path)
        ids, reviewed = choose(self.truth, request["seed"])
        if (request["ids"], request["review"]) != (ids, reviewed) or not stamp(self.info.get("finishedAt")) or stamp(request["at"]) < stamp(self.info["finishedAt"]):
            self.fail("SAMPLE_MISSING", "audit-request.json", "씨앗과 목록이 맞지 않거나 제작이 끝나기 전에 골랐다")
        return ids, reviewed

    def meshes(self):
        self.mesh = {}
        try:
            record, self.mesh = drawn.buildings(self.run / "drawn")
        except (OSError, ValueError, KeyError) as error:
            record = {"errors": []}
            self.fail("NOT_DRAWN", "drawn", f"{type(error).__name__} {error}")
        for error in record["errors"]:
            self.fail("MODEL_LOAD_FAILED", "지도 화면", error)
        for name in sorted(set(record.get("modulesRequested") or []) - set(record.get("modulesLoaded") or [])):
            self.fail("MODEL_LOAD_FAILED", name, "받지 못한 모듈")
        # 헐려서 뺀 건물은 그려지지 않는 것이 맞다. 잘못 뺀 것은 B15가 잡는다.
        gone = {key for row in self.replaced if row.get("state") != "찾는 중" for key in row.get("removed") or []}
        self.ids, self.reviewed = ([key for key in keys if key not in gone] for keys in self.sample())
        rows = {str(item.get("id")): item for item in self.buildings}
        special = {str(key): item for item in self.landmarks for key in item.get("buildings") or []}
        major = {key for key, item in rows.items() if item.get("class") == "major"}
        for key in [*self.ids, *sorted((set(special) | major) - set(self.ids))]:
            if key not in self.mesh:
                self.fail("NOT_DRAWN", key, special.get(key, {}).get("name", ""))
        for key, found in self.mesh.items():
            row, model = rows.get(key) or {}, found["model"]
            if model.get("fallback"):
                self.fail("MODEL_LOAD_FAILED", special.get(key, row).get("name") or key, f"대신 그림 {model['fallback']}")
            height = ((row.get("values") or {}).get("height") or {}).get("value")
            if isinstance(height, (int, float)) and isinstance(row.get("baseY"), (int, float)):
                gap = min((found[name] - row["baseY"] - height for name in ("top", "bulk")), key=abs)
                if abs(gap) > limit("meshHeightM"):
                    self.fail("MESH_HEIGHT", key, f"{gap:+.2f}m")
            elif key in rows:
                self.fail("MESH_HEIGHT", key, "높이나 바닥 높이가 없다")
            if key in self.truth.buildings:
                outline = self.truth.buildings[key]["outline"]
                ratio = drawn.matches(found["cover"], outline)
                if ratio < limit("meshOverlap"):
                    self.fail("MESH_OUTLINE", key, f"겹침 {ratio:.3f}")
            if len(found["materials"]) < limit("materials"):
                self.fail("ONE_MATERIAL", key, found["materials"])
            if (key in special or key in major) and model.get("kind") not in RULES["models"]:
                self.fail("GENERIC_LANDMARK", special.get(key, row).get("name") or key, model)
        prints = defaultdict(list)
        for key, item in special.items():
            if key in self.mesh:
                prints[self.mesh[key]["print"]].append((item.get("name"), key))
                if self.mesh[key]["levels"] <= 2:
                    self.fail("PRISM_LANDMARK", item.get("name"), f"{key} 높이가 다른 부위가 없다")
        for group in prints.values():
            if len({name for name, _ in group}) > 1:
                self.fail("SHARED_MODEL", ", ".join(sorted({name for name, _ in group})), "크기만 바꾼 같은 모형")
        for item in self.landmarks:
            if not item.get("buildings"):
                self.fail("NOT_DRAWN", item.get("name"), "연결된 건물이 없다")

    # ---- 판정
    def reviews(self):
        rows = self.rows("reviews.ndjson", "REVIEW_MISSING")
        latest = {}
        for item in rows:
            latest[str(item.get("target"))] = item
        wanted = {str(item["buildings"][0]): item for item in self.landmarks if item.get("buildings")}
        wanted.update({key: {} for key in self.reviewed if key not in wanted})
        makers = self.info.get("makers") or []
        hands = {str(maker.get(key)) for maker in makers for key in ("agent", "session") if maker.get(key)}
        current = {item["image"].get("sha256"): item for item in self.captures if isinstance(item.get("image"), dict)}
        used, words = {}, {}
        for key, landmark in wanted.items():
            name, item = landmark.get("name") or key, latest.get(key)
            if not item:
                self.fail("REVIEW_MISSING", name)
                continue
            judge = item.get("judge") or {}
            if not judge.get("agent") or not judge.get("session") or not makers or {str(judge["agent"]), str(judge["session"])} & hands:
                self.fail("SELF_JUDGED", name, judge)
            scores = item.get("scores") or {}
            for part in RUBRIC["items"]:
                score = scores.get(part["id"]) or {}
                if not isinstance(score.get("pass"), bool) or not told(score.get("observed")):
                    self.fail("RUBRIC_INCOMPLETE", name, part["title"])
                elif not score["pass"]:
                    self.fail("REVIEW_FAILED", name, f"{part['title']} {score['observed']}")
            text = json.dumps([(scores.get(part["id"]) or {}).get("observed") for part in RUBRIC["items"]], ensure_ascii=False)
            if words.setdefault(text, key) != key:
                self.fail("COPIED_REVIEW", name, words[text])
            found = {}
            for part in ("photo", "ours", "sheet"):
                found[part] = self.image(item.get(part))
                if not found[part] or found[part]["flat"]:
                    self.fail("IMAGE_MISSING", name, part)
                    found[part] = None
                    continue
                for (other, role), mark in used.items():
                    if (other != key or role != part) and (mark == found[part]["sha256"] or isinstance(mark, int) and (mark ^ found[part]["mark"]).bit_count() <= 2):
                        self.fail("IMAGE_REUSED", name, f"{part}이 {other}의 {role}과 같다")
                        break
                used[key, part], used[key, part + " 무늬"] = found[part]["sha256"], found[part]["mark"]
            shot = current.get((item.get("ours") or {}).get("sha256"))
            if not shot or str(shot.get("building")) != key or stamp(item.get("at")) is None or stamp(shot.get("at")) and stamp(item["at"]) < stamp(shot["at"]):
                self.fail("STALE_REVIEW", name, "이번 실행의 이 건물 화면이 아니다")
            elif found["ours"]:
                self.wall(name, shot)
            photo = next((one for one in landmark.get("photos") or [] if one.get("sha256") == (item.get("photo") or {}).get("sha256")), item.get("photo") or {})
            self.photo(key, landmark, photo)
            bearings = photo.get("bearing"), (shot or {}).get("bearing")
            if not all(isinstance(one, (int, float)) for one in bearings) or abs((bearings[0] - bearings[1] + 180) % 360 - 180) > limit("angle"):
                self.fail("ANGLE_MISMATCH", name, bearings)
            against = item.get("gwangju") or {}
            marks = {part["id"]: (against.get("scores") or {}).get(part["id"]) or {} for part in RUBRIC["gwangju"]["items"]}
            lacking = [part for part, mark in marks.items() if mark.get("value") not in RUBRIC["gwangju"]["values"] or not told(mark.get("observed"))]
            if not self.image(against.get("image")) or not against.get("kind") or lacking:
                self.fail("GWANGJU_MISSING", name, lacking)
            worse = [part for part, mark in marks.items() if mark.get("value") == "worse"]
            if worse:
                self.fail("BELOW_GWANGJU", name, [f"{part} {marks[part].get('observed')}" for part in worse])

    def wall(self, name, shot):
        box = shot.get("wall")
        if not box or len(box) != 4:
            return self.fail("BLANK_WALL", name, "정면 벽의 화면 범위(wall)가 없다")
        with Image.open(self.where(shot["image"]["path"])) as picture:
            share = detail(picture.convert("L").crop((box[0], box[1], box[0] + box[2], box[1] + box[3])))
        if share < limit("wallDetail"):
            self.fail("BLANK_WALL", name, f"경계 화소 {share:.3f}")

    def photo(self, key, landmark, photo):
        """찍은 자리가 있으면 그 자리에서 사진 가운데 쪽으로 선을 그어 처음 닿는 건물을 본다. 없으면 출처 제목에 이름이 있어야 한다."""
        name, own = landmark.get("name") or key, set(map(str, landmark.get("buildings") or [key]))
        if all(isinstance(photo.get(part), (int, float)) for part in ("lat", "lon", "bearing")):
            x, y = to_grid(photo["lon"], photo["lat"])
            hits, (tree, keys) = Counter(), self.truth.tree
            for turn in (-6, -3, 0, 3, 6):
                angle = radians(photo["bearing"] + turn)
                line, nearest = LineString([(x, y), (x + sin(angle) * 1500, y + cos(angle) * 1500)]), (1e9, None)
                for index in tree.query(line, predicate="intersects"):
                    outline = self.truth.buildings[keys[index]]["outline"]
                    if not outline.contains(Point(x, y)):
                        nearest = min(nearest, (line.intersection(outline).distance(Point(x, y)), keys[index]))
                hits[nearest[1]] += 1
            if not own & set(hits) or hits.most_common(1)[0][0] not in own and hits[next(iter(own & set(hits)))] < 2:
                self.fail("WRONG_PHOTO", name, f"먼저 보이는 건물 {hits.most_common(2)}")
        else:
            own_row = self.truth.buildings.get(key)
            title = re.sub(r"\s", "", str(photo.get("title") or "")).lower()
            names = [re.sub(r"\s", "", one).lower() for one in [landmark.get("name"), *(landmark.get("aliases") or []), key, *([own_row["name"], own_row["lot"]] if own_row else [])] if one]
            if not photo.get("source") or not any(one in title for one in names):
                self.fail("WRONG_PHOTO", name, f"찍은 자리가 없고 제목에 이름이 없다: {photo.get('title')}")

    def controls(self):
        rows = self.info.get("controls") or []
        if len({row.get("fault") for row in rows if told(row.get("fault")) and row.get("verdict") == "fail"}) < RULES["controls"] or any(row.get("verdict") != "fail" for row in rows):
            self.fail("JUDGE_UNTESTED", "run.json", [(row.get("fault"), row.get("verdict")) for row in rows])

    def coverage(self):
        zones = [tiles_box(*read(path)["tiles"]) for path in sorted(self.cache.glob("places/*-landmarks.json")) if read(path).get("tiles")] or [self.box]
        key = "outside", tuple(zones)
        if key not in self.hashes:
            self.hashes[key] = outside(self.truth.file(VWORLD), zones)
        total, left = self.hashes[key]
        if left:
            self.fail("SEOUL_UNCOVERED", "구역 전체", f"어느 구역에도 들지 않는 브이월드 도형 {left}/{total}")

    def existing(self):
        """이미 만든 모형과 멈춘 작업. 장부만 믿지 않고 지도 코드의 건물키와 저장소의 브랜치·stash를 직접 본다."""
        path = self.repo / "game-map/tools/factory/revive/inventory.json"
        rows = read(path).get("entries", []) if path.is_file() else []
        listed = {key.removeprefix("gis_buildings/"): row for row in rows for key in row.get("keys") or []}
        done = lambda row: row.get("verdict") in ("그대로", "고쳐서", "새로") and told(row.get("reason")) and told(row.get("photo")) and self.git("cat-file", "-e", f"{row.get('commit')}^{{commit}}") is not None
        for row in rows:
            if not done(row):
                self.fail("INVENTORY_BLANK", row.get("name"), {name: row.get(name) for name in ("verdict", "photo", "commit")})
        made = {key for path in sorted((self.repo / "game-map/src/world-real").rglob("*.js")) if "factory" not in path.parts and not path.name.endswith(".test.js")
                for key in re.findall(r"gis_buildings/(\d{14})", path.read_text(encoding="utf-8"))}
        for key in sorted(made - set(listed)):
            self.fail("INVENTORY_BLANK", key, "지도 코드에 모형이 있는데 장부에 없다")
        for key in sorted(made | set(listed)):
            used = self.mesh.get(key, {}).get("model", {})
            if used.get("kind") in (None, "auto") and not used.get("fallback") and key in self.mesh or str(used.get("model")).startswith("parts:") or used.get("kind") == "settings":
                row = listed.get(key) or {}
                wrong, parts = row.get("wrongParts") or [], row.get("parts") or []
                if row.get("verdict") != "새로" or not parts or len(wrong) * 2 <= len(parts) or not all(told(one.get("reason")) for one in wrong):
                    self.fail("EXISTING_SKIPPED", row.get("name") or key, f"그린 것 {used.get('kind')} {used.get('model')}, 장부 판정 {row.get('verdict')}, 틀린 부위 {len(wrong)}/{len(parts)}")
        path = self.repo / "game-map/tools/factory/audit/origins.json"
        stashes = self.git("stash", "list", "--format=%H") or ""
        for origin in read(path) if path.is_file() else []:
            kept = origin["commit"] in stashes if origin["kind"] == "stash" else self.git("rev-parse", "--verify", "-q", "refs/heads/" + origin["name"]) is not None
            row = next((one for one in rows if one.get("name") == f"{origin['kind']} {origin['name']}"), None)
            if not row:
                self.fail("INVENTORY_BLANK", origin["name"], "멈춘 작업이 장부에 없다")
            if not kept and not (row and done(row)):
                self.fail("ORIGIN_DELETED", origin["name"], f"판정이나 반영이 끝나지 않았는데 {origin['kind']}가 없다")

    def git(self, *args):
        shown = subprocess.run(["git", "-C", str(self.repo), *args], capture_output=True, text=True, check=False)
        return shown.stdout if shown.returncode == 0 else None

    # ---- 서버 기록
    def server(self):
        listed = {item.get("landmark"): item for item in self.rows("server.ndjson", "SERVER_MISSING")}
        for item in self.landmarks:
            name, row = item.get("name"), listed.get(item.get("name"))
            if not row or not row.get("sources") or not stamp(row.get("updatedAt")):
                self.fail("SERVER_MISSING", name)
                continue
            kinds = {self.mesh.get(str(key), {}).get("model", {}).get("kind", "missing") for key in item.get("buildings") or []}
            empty = sorted(face for face, state in (item.get("faces") or {}).items() if not state.get("photos"))
            if {row.get("model")} != kinds or sorted(row.get("emptyFaces") or []) != empty:
                self.fail("SERVER_MISMATCH", name, f"서버 {row.get('model')} {row.get('emptyFaces')}, 그려진 것 {sorted(kinds)} {empty}")

    # ---- 이유, 문턱, 코드
    def reasons(self):
        def walk(value, trail):
            if isinstance(value, dict):
                for key, item in value.items():
                    if key in ("reason", "unused", "rejected", "note", "error") and isinstance(item, str):
                        if LICENSE.search(item):
                            self.fail("LICENSE_EXCUSE", trail, item)
                        if LATER.search(item):
                            self.fail("POSTPONED", trail, item)
                    walk(item, trail)
            elif isinstance(value, list):
                for item in value:
                    walk(item, trail)
        for path in sorted([*self.run.glob("*.ndjson"), self.run / "run.json"]):
            if path.is_file():
                for number, line in enumerate(path.read_text(encoding="utf-8", errors="replace").splitlines() if path.suffix == ".ndjson" else [path.read_text(encoding="utf-8")], 1):
                    try:
                        walk(json.loads(line), f"{path.name}:{number}")
                    except ValueError:
                        pass

    def limits(self):
        for name, value in (self.info.get("limits") or {}).items():
            if name not in LIMITS or not isinstance(value, (int, float)) or looser(LIMITS[name], value, limit(name)):
                self.fail("THRESHOLD_LOWERED", name, f"제작기 {value}, 검수 {LIMITS.get(name, {}).get('value')}")
        if set(LIMITS) - set(self.info.get("limits") or {}):
            self.fail("THRESHOLD_LOWERED", "run.json", f"적지 않은 문턱 {sorted(set(LIMITS) - set(self.info.get('limits') or {}))}")
        for name, text in history(HERE / "thresholds.json"):
            for key, item in text.items():
                if key not in LIMITS or looser(item, limit(key), item["value"]):
                    self.fail("THRESHOLD_LOWERED", key, f"커밋 {name}에서는 {item['value']}")

    def code(self):
        for path, line, text in region_words(self.repo, self.cache):
            self.fail("REGION_SPECIFIC_CODE", f"{path}:{line}", text)
        for path, line, text in screen_words(self.repo):
            self.fail("LABEL_ON_SCREEN", f"{path}:{line}", text)


def near(one, other):
    return one == other or all(isinstance(value, (int, float)) for value in (one, other)) and abs(one - other) <= .011


def looser(item, value, base):
    return value > base if item["loose"] == "up" else value < base


def history(path):
    git = lambda *args: subprocess.run(["git", "-C", str(path.parent), *args], capture_output=True, text=True, check=False)
    for commit in git("log", "--format=%h", "--", path.name).stdout.split():
        shown = git("show", f"{commit}:./{path.name}")
        if shown.returncode == 0:
            yield commit, json.loads(shown.stdout)


def detail(picture):
    """옆·아래 화소와 밝기가 12 넘게 차이 나는 화소의 비율."""
    width, height = picture.size
    if width < 8 or height < 8:
        return 0
    data = picture.tobytes()
    edges = sum(abs(data[y * width + x] - data[y * width + x + 1]) > 12 or abs(data[y * width + x] - data[(y + 1) * width + x]) > 12
                for y in range(height - 1) for x in range(width - 1))
    return edges / ((width - 1) * (height - 1))


def literals(path):
    """코드의 문자열과 숫자, 이름(주석과 파이썬 설명문 제외)을 (줄, 글)로."""
    text = path.read_text(encoding="utf-8", errors="replace")
    if path.suffix == ".py":
        fresh = True
        for token in tokenize.generate_tokens(io.StringIO(text).readline):
            if token.type in (tokenize.STRING, tokenize.NUMBER, tokenize.NAME, getattr(tokenize, "FSTRING_MIDDLE", -1)):
                if not (fresh and token.type == tokenize.STRING):
                    yield token.start[0], token.string
            if token.type not in (tokenize.COMMENT, tokenize.NL):
                fresh = token.type in (tokenize.NEWLINE, tokenize.INDENT, tokenize.DEDENT, tokenize.ENCODING)
    else:
        kept = re.sub(r"/\*.*?\*/", lambda m: "\n" * m.group().count("\n"), text, flags=re.S)
        for number, line in enumerate(kept.split("\n"), 1):
            yield number, re.sub(r"(^|[^:\"'`])//.*$", r"\1", line)


def region_words(repo, cache):
    """제작기 코드에 박힌 구역 이름, 서울 좌표, 건물 번호."""
    regions = [item for path in [repo / f"game-map/geodata/cities/{RULES['city']}/regions.json"] if path.is_file() for item in read(path)]
    names = {item["id"] for item in regions} | {path.name.removesuffix("-landmarks.json") for path in Path(cache).glob("places/*-landmarks.json")}
    titles = {part for item in regions for part in re.split(r"[·\s]", item["title"]) if len(part) >= 2}
    word = re.compile("|".join([rf"(?<![A-Za-z]){re.escape(name)}(?![A-Za-z])" for name in sorted(names) if len(name) > 3] + [re.escape(name) for name in sorted(titles)])
                      or "$^", re.I)
    place = re.compile(r"(?<![\d.])(?:37\.[4-7]\d{3,}|12[67]\.\d{4,})|(?<!\d)11\d{3}0\d{8}(?!\d)")
    for path in sorted((Path(repo) / "game-map/tools/factory").rglob("*")):
        parts = path.relative_to(Path(repo) / "game-map/tools/factory").parts
        if path.suffix not in (".py", ".js", ".mjs", ".cjs", ".ts") or parts[0] == "audit" or re.search(r"(^test_|\.test\.)", path.name):
            continue
        for line, text in literals(path):
            found = word.search(text.replace("_", " ")) or place.search(text)
            if found:
                yield path.relative_to(repo).as_posix(), line, found.group()


def screen_words(repo):
    for path in sorted((Path(repo) / "game-map/src").rglob("*.js")):
        if not path.name.endswith(".test.js"):
            for line, text in literals(path):
                if re.search("미완성|추정", text):
                    yield path.relative_to(repo).as_posix(), line, text.strip()


def choose(truth, seed):
    inside = sorted(key for key, item in truth.buildings.items() if item["inside"])
    ids = random.Random(seed).sample(inside, min(int(limit("meshSample")), len(inside)))
    return ids, ids[:int(limit("reviewSample"))]


def place(key, outline):
    """drawn.mjs가 찾아갈 자리와 원자료 윤곽."""
    outline = max(outline.geoms, key=lambda part: part.area) if hasattr(outline, "geoms") else outline
    middle = outline.representative_point()
    lon, lat = to_degrees(middle.x, middle.y)
    return {"id": key, "lat": lat, "lon": lon, "east": middle.x, "north": middle.y, "ring": [list(point) for point in outline.exterior.coords]}


def request(run, cache, repo=REPO, truth=None, seed=None):
    audit = Audit(run, cache, repo, truth)
    info = read(audit.run / "run.json")
    if info.get("status") != "done":
        raise SystemExit("제작이 끝나지 않았다. 끝난 뒤에 표본을 고른다.")
    audit.box = audit.zone(info["region"])
    truth = audit.truth
    seed = seed or secrets.token_hex(16)
    ids, reviewed = choose(truth, seed)
    text = json.dumps({"seed": seed, "at": datetime.now(timezone.utc).isoformat(), "ids": ids, "review": reviewed}, indent=1)
    kept = audit.cache / "factory/audit/requests" / f"{info['id']}.json"
    kept.parent.mkdir(parents=True, exist_ok=True)
    for path in (kept, audit.run / "audit-request.json"):
        path.write_text(text)
    rows = {str(item.get("id")): item for item in audit.rows("buildings.ndjson")}
    special = {str(key) for item in audit.rows("landmarks.ndjson") for key in item.get("buildings") or []} | {key for key, item in rows.items() if item.get("class") == "major"}
    shapes = {key: truth.buildings[key]["outline"] if key in truth.buildings else make_valid(Polygon(rows[key]["outline"]["ring"]))
              for key in [*ids, *sorted(special - set(ids))] if key in truth.buildings or rows.get(key, {}).get("outline")}
    (audit.run / "audit-targets.json").write_text(json.dumps([place(key, outline) for key, outline in shapes.items()]))
    return seed, ids, reviewed


def sheet(run, cache, target, repo=REPO):
    """사진 | 우리 화면 | 광주 기준 그림을 한 장으로. review-inputs.ndjson의 한 줄을 읽고 판정 양식을 돌려준다."""
    audit = Audit(run, cache, repo)
    row = next((item for item in audit.rows("review-inputs.ndjson") if str(item.get("target")) == target), None)
    if not row:
        raise SystemExit(f"review-inputs.ndjson에 {target}이 없다.")
    board = Image.new("RGB", (3 * 960, 760), "#111")
    pen, font = ImageDraw.Draw(board), ImageFont.truetype("/System/Library/Fonts/AppleSDGothicNeo.ttc", 26)
    for index, (part, title) in enumerate((("photo", "실물 사진"), ("ours", "우리 화면"), ("gwangju", "광주 기준판"))):
        if not audit.image(row[part]):
            raise SystemExit(f"{target} {part} 그림이 없거나 해시가 다르다.")
        with Image.open(audit.where(row[part]["path"])) as picture:
            picture = picture.convert("RGB")
            picture.thumbnail((950, 710))
            board.paste(picture, (index * 960 + (960 - picture.width) // 2, 46 + (710 - picture.height) // 2))
        pen.text((index * 960 + 12, 8), f"{title} · {row.get('name', target)}", font=font, fill="#fff")
    path = audit.run / "sheets" / f"{re.sub(r'[^0-9A-Za-z-]', '-', target)}.jpg"
    path.parent.mkdir(exist_ok=True)
    board.save(path, quality=90)
    blank = {"pass": None, "observed": ""}
    return {"target": target, "judge": {"agent": "", "session": ""}, "at": "", "photo": row["photo"], "ours": row["ours"],
            "sheet": {"path": f"run:sheets/{path.name}", "sha256": digest(path)}, "scores": {item["id"]: blank for item in RUBRIC["items"]},
            "gwangju": {"image": row["gwangju"], "kind": "", "scores": {item["id"]: {"value": None, "observed": ""} for item in RUBRIC["gwangju"]["items"]}}}


def zone_run(args):
    """설계서 1.13: 모듈 파일을 모아 검사하고 F/audit/<구역>.json을 쓴다. 지도 장면은 제작 쪽이 아니라 여기서 연다."""
    import intake
    from recompute import tiles_in
    factory, cache = args.cache / "factory", args.cache
    place = args.out or factory / "audit"
    for zone in args.region:
        run = place / "runs" / f"{args.run}-{zone}"
        box = Audit(run, cache, args.repo).zone(zone)
        intake.gather(factory, args.repo, RULES["city"], zone, args.tiles.split(",") if args.tiles else tiles_in(box), args.run, run)
        truth = {box: Raw(cache, box)}
        ids = []
        if read(run / "run.json")["status"] == "done":
            _, ids, _ = request(run, cache, args.repo, truth, args.seed)
            subprocess.run(["node", str(HERE / "drawn.mjs"), str(run / "audit-targets.json"), str(run / "drawn"), "--city", RULES["city"], "--public", str(args.repo / "public")], check=False)
        audit = Audit(run, cache, args.repo, truth)
        result = audit.check()
        rows, items = {str(item.get("id")): item for item in audit.buildings}, []
        for key in ids:
            want = settle(truth[box], key, RULES)
            where = f"AL_D010 행 {truth[box].buildings[key]['row'] + 1}"
            for field, title in (("floors", "층수"), ("height", "높이")):
                ours, (raw, source) = ((rows.get(key) or {}).get("values", {}).get(field) or {}).get("value"), want[field]
                if source and not annex(truth[box], key, field):
                    items.append({"stage": 2, "check": title, "key": f"gis_buildings/{key}", "ours": ours, "raw": raw, "ok": isinstance(ours, (int, float)) and abs(ours - raw) <= (limit("heightM") if field == "height" else 0), "evidence": f"{source} {where}"})
        stage = {"A": 2, "B": 2, "C": 4, "D": 3, "E": 1, "F": 4, "G": 7}
        steps = {"E1": 1, "E2": 2, "E3": 3, "E4": 4, "E5": 5, "E6": 6}
        items += [{"stage": steps.get(one["requirement"], stage[one["requirement"][0]]), "check": one["code"], "key": one["target"], "ours": one["detail"], "raw": None, "ok": False, "evidence": one["requirement"]} for one in result["findings"]]
        place.mkdir(parents=True, exist_ok=True)
        (place / f"{zone}.json").write_text(json.dumps({"v": 1, "zone": zone, "run": args.run, "seed": read(run / "audit-request.json")["seed"] if ids else None, "sample": [f"gis_buildings/{key}" for key in ids], "passed": result["passed"], "summary": result["summary"], "unread": result["unread"], "items": items}, ensure_ascii=False))
        print(zone, "표본", len(ids), "어긋남", Counter(one["code"] for one in result["findings"]).most_common(12))
    return 0


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("command", choices=("sample", "check", "traps", "recompute", "sheet", "count", "requirements", "zone"))
    parser.add_argument("target", nargs="*")
    parser.add_argument("--cache", type=Path, default=REPO / "game-map/.terrain-cache/seoul", help="서울 원천 폴더")
    parser.add_argument("--repo", type=Path, default=REPO)
    parser.add_argument("--region", "--zone", action="append")
    parser.add_argument("--run")
    parser.add_argument("--drawn", action="store_true", help="recompute에서 지도를 열어 그려진 모양까지 잰다(npm run build:map 뒤)")
    parser.add_argument("--tiles", help="쉼표로 이은 조각 이름. 없으면 구역 전체")
    parser.add_argument("--out", type=Path)
    parser.add_argument("--seed")
    parser.add_argument("--count", type=int, default=200)
    args = parser.parse_args()
    if args.command == "requirements":
        for item in REQUIREMENTS:
            print(item["id"], item["title"], "·", item["text"], "·", item["from"])
    elif args.command == "count":
        print(count_rows(args.target[0]))
    elif args.command == "zone":
        return zone_run(args)
    elif args.command == "recompute":
        import recompute
        return recompute.main(args)
    elif args.command == "sample":
        seed, ids, reviewed = request(args.target[0], args.cache, args.repo, seed=args.seed)
        print("씨앗", seed, "메시 표본", len(ids), "사진 대조 표본", len(reviewed))
    elif args.command == "sheet":
        print(json.dumps(sheet(args.target[0], args.cache, args.target[1], args.repo), ensure_ascii=False))
    elif args.command == "traps":
        import traps
        return traps.main(args)
    else:
        result = Audit(args.target[0], args.cache, args.repo).check()
        (Path(args.target[0]) / "audit.json").write_text(json.dumps(result, ensure_ascii=False, indent=1))
        shown = Counter()
        for item in result["findings"]:
            shown[item["code"]] += 1
            if shown[item["code"]] <= 5:
                print(item["requirement"], item["code"], item["target"], item["detail"])
        for code, count in shown.items():
            if count > 5:
                print(OF_CODE[code], code, f"모두 {count}건")
        bad = sum(1 for item in result["summary"] if item["findings"])
        print(f"요구 {len(REQUIREMENTS)}개 가운데 어긋난 요구 {bad}개, 어긋난 것 {len(result['findings'])}건, 눈으로만 보는 요구 {sum(item['how'] == '눈' for item in result['summary'])}개는 F3 판정에 들어 있다")
        return 0 if result["passed"] else 1
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, KeyError, ValueError) as error:
        print("검사를 끝내지 못했다:", type(error).__name__, error, file=sys.stderr)
        sys.exit(1 if "zone" in sys.argv[1:2] else 2)
