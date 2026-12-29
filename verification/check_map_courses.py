"""지도 코스 조절(070, 073)과 방문 통계의 API와 화면: 최고관리자만 읽고 쓰며, 틀린 값과 다른 출처를 거부하고, 저장한 값이 게임이 읽는 주소까지
가는지 본다. 두 코스의 최대 목록과 저장·요청 크기도 확인한다. 일회용 DB와 로컬 저장소, 서버를 띄워 확인하고 운영 DB에는 접속하지 않는다. `python3 verification/check_map_courses.py`"""
import copy
import json
import os
from pathlib import Path
import uuid

import check_argos_copy as host

ROOT = Path(__file__).resolve().parent.parent
ARGOS, TOURS, SIGHTS = "/api/admin/argos-course", "/api/admin/tours", "/api/admin/sights"
MARKUP = "<img src=x onerror=alert(1)>"


def largest_argos(base):
    places = []
    for index in range(10):
        places.append({
            "id": f"own_stop{index:04d}", "name": "새 장소" * 4 + f"{index:04d}",
            "words": {"en": "Test site " * 3 + f"{index:010d}", "ja": "試験地点" * 10, "de": "Testort " * 4 + f"{index:08d}"},
            "tier": "CORE", "coords": {"lat": 37.55, "lng": round(126.97 + index * 0.001, 3)},
            "radiusM": 300, "scanSec": 4, "roadM": 40,
        })
    ids = [place["id"] for place in places]
    courses, legs = [], {}
    start, *rest = base["plans"]["long"]
    for index in range(10):
        identifier = f"own_line{index:04d}"
        stops = [start, *ids[index:], *ids[:index], *rest]
        courses.append({"id": identifier, "name": "시험 코스" * 3 + f"{index:05d}",
                        "words": {"en": "Test route " * 3 + f"{index:007d}", "ja": "試験行程" * 10, "de": "Testweg " * 4 + f"{index:08d}"},
                        "shown": True, "stops": stops})
        # 합성 구간은 각 장소 쌍의 직선 거리보다 길고 구간 거리 상한보다 짧다.
        legs[identifier] = [20_000] * (len(stops) - 1)
    return {**base, "places": places, "courses": courses, "autoPlan": courses[-1]["id"], "legs": legs}


def tours_at_size(defaults, size):
    tours = []
    for index in range(60):
        stops = []
        longitude = round(126.96 + index * 0.0005, 4)
        for number in range(12):
            at = [round(37.55 + number * 0.0006, 4), longitude]
            stop = {"name": f"시험 정류장 {number + 1}", "at": at,
                    "words": {"en": f"Stop {number + 1}", "ja": f"試験地点 {number + 1}", "de": f"Halt {number + 1}"}}
            if stops:
                # 같은 경도의 두 지점은 약 67m 떨어져 있다. 양끝 좌표를 길에 담는다.
                stop.update(path=[stops[-1]["at"], at], metres=67)
            stops.append(stop)
        tours.append({"id": f"own-walk{index:04d}", "title": f"시험 산책 {index + 1}", "intro": "서울의 시험 코스",
                      "words": {"en": {"title": "Test walk", "intro": "A short walk in Seoul"},
                                "ja": {"title": "試験散歩", "intro": "ソウルの試験コース"},
                                "de": {"title": "Testspaziergang", "intro": "Ein kurzer Weg in Seoul"}},
                      "shown": True, "from": "", "until": "", "by": "종로구", "stops": stops})
    content = {"tours": tours, "removed": [tour["id"] for tour in defaults["tours"]]}
    # JSONB의 UTF-8 크기에 맞춰 기존 외국어 칸을 채운다. 공백이나 모르는 칸으로 저장 크기를 늘리지 않는다.
    remaining = size - len(json.dumps(content, ensure_ascii=False).encode())
    assert remaining >= 0, (size, remaining)
    for tour in tours:
        for stop in tour["stops"]:
            for language, word in stop["words"].items():
                count = min(80 - len(word), remaining)
                stop["words"][language] += "x" * count
                remaining -= count
                if not remaining:
                    assert len(json.dumps(content, ensure_ascii=False).encode()) == size
                    return content
    raise AssertionError((size, remaining))


def body_at_size(body, size):
    written = json.dumps(body, ensure_ascii=False, separators=(",", ":"))
    remaining = size - len(written.encode())
    assert remaining >= 0, (size, remaining)
    return written + " " * remaining


def check_course_limits(get, post, query, web_query, account, argos, tours):
    full_argos = largest_argos(argos)
    extra_place = {**full_argos["places"][0], "id": "own_stop0010", "name": "열한째 장소"}
    first, *rest = argos["plans"]["short"]
    extra_course = {"id": "own_line0010", "name": "열한째 코스", "shown": True, "stops": [first, extra_place["id"], *rest]}
    too_many = {**full_argos, "places": [*full_argos["places"], extra_place], "courses": [*full_argos["courses"], extra_course],
                "legs": {**full_argos["legs"], extra_course["id"]: [20_000] * (len(extra_course["stops"]) - 1)}}
    for name, path, public, key, content, rejected, fields, request_limit in (
        ("argos", ARGOS, "/api/map/argos-course", "course", full_argos, too_many, {"places", "courses"}, 32 * 1024),
        ("tours", TOURS, "/api/map/tours", "list", tours_at_size(tours, 200_000), tours_at_size(tours, 200_001), {"tours"}, 256 * 1024),
    ):
        base = get(path)[1]["revision"]
        revision = base + 1
        assert post(path, body_at_size({"baseRevision": base, key: content}, request_limit)) == (201, {"revision": revision}), name
        size = len(json.dumps(content, ensure_ascii=False).encode())
        assert (0 < size <= 24_000 if name == "argos" else size == 200_000), (name, size)
        assert query(f"SELECT octet_length(content::text) FROM map_course_versions WHERE course = '{name}' AND revision = {revision}") == str(size)
        saved = get(path if name == "argos" else path + f"?revision={revision}")[1]
        expected_editor = {**content, "hidden": []} if name == "argos" else content
        assert saved["revision"] == revision and saved[key] == expected_editor, (name, revision)

        revisions = f"SELECT count(*), max(revision) FROM map_course_versions WHERE course = '{name}'"
        expected_rows = query(revisions)
        expected_public = {"v": 1, "revision": revision, "content": content}

        def unchanged():
            assert query(revisions) == expected_rows, name
            status, shown = get(public, signed=False)
            assert status == 200 and shown == expected_public, (name, status, revision)

        unchanged()
        rejected_body = json.dumps({"baseRevision": revision, key: rejected}, ensure_ascii=False)
        assert len(rejected_body.encode()) <= request_limit
        status, error = post(path, rejected_body)
        assert status == 400 and error["code"] == "INVALID_COURSE" and {each["field"] for each in error["errors"]} == fields, (name, status, error)
        if name == "tours":
            assert "저장할 크기를 넘었다" in error["errors"][0]["message"], error
        unchanged()

        oversized = body_at_size({"baseRevision": revision, key: content}, request_limit + 1)
        assert post(path, oversized) == (413, {"code": "BODY_TOO_LARGE"}), name
        unchanged()

        if name == "argos":
            # 게임모드에서 허용하는 최대 목록은 판본 상한보다 작다. 바이트 경계는 저장 함수에서 대조한 뒤 되돌린다.
            overhead = len(json.dumps({"x": ""}).encode())
            for boundary, outcome in ((24_000, "saved"), (24_001, "invalid")):
                done = web_query(f"""BEGIN;
                    SELECT outcome FROM save_map_course('{account}', 'argos', {revision}, jsonb_build_object('x', repeat('x', {boundary - overhead})));
                    ROLLBACK;""")
                assert done.returncode == 0 and done.stdout.strip() == outcome, (boundary, done.stdout, done.stderr)
                unchanged()
        print(f"{name}: 정상 최대 목록 {size:,}바이트 저장·공개 201, 초과 목록 400, 요청 상한 {request_limit:,}바이트를 1바이트 넘으면 413, 거절 뒤 판본·공개 내용 같음.")


def checks(request, query, web_query, origin, account, db_log):
    cookie = None

    def send(method, path, body=None, signed=True, **headers):
        headers = {**({"Cookie": cookie} if signed else {}), **({"Origin": origin, "Content-Type": "application/json"} if method == "POST" else {}), **headers}
        status, found, value = request(method, path, body if body is None or isinstance(body, str) else json.dumps(body), **headers)
        text = value.decode("utf-8", "replace")
        return status, {name.lower(): item for name, item in found.items()}, json.loads(text) if text.startswith("{") else text

    post = lambda path, body, **more: send("POST", path, body, **more)[::2]
    get = lambda path, **more: send("GET", path, **more)[::2]
    status, headers, _ = request("POST", "/api/local-session", None, Origin=origin, Authorization="Bearer " + os.environ["LQ_CHECK_SECRET"])
    assert status == 200, status
    cookie = next(value.split(";", 1)[0] for name, value in headers.items() if name.lower() == "set-cookie")
    query(f"INSERT INTO accounts VALUES ('{account}') ON CONFLICT DO NOTHING")
    query(f"DELETE FROM account_roles WHERE account_id = '{account}'")
    query(f"INSERT INTO account_roles VALUES ('{account}', 'quest_publisher')")

    argos = json.loads((ROOT / "src/shared/argos-course/defaults.json").read_text())
    tours = {"tours": [{"id": row["id"], "title": row["title"], "intro": "", "shown": True, "from": "", "until": "", "stops": row["stops"]}
                       for row in json.loads((ROOT / "src/shared/seoul-tours/tours.json").read_text())]}
    none = {"events": [], "places": []}
    routes = [(ARGOS, "/api/map/argos-course", "course", argos), (TOURS, "/api/map/tours", "list", tours), (SIGHTS, "/api/map/sights", "list", none)]
    for path, _, key, content in routes:
        body = {"baseRevision": 0, key: content}
        assert get(path, signed=False)[0] == post(path, body, signed=False)[0] == 401, path
        assert get(path) == post(path, body) == (403, {"code": "SUPER_ADMIN_REQUIRED"}), path
    pages = ("/admin/argos-course", "/admin/tours", "/admin/sights", "/admin/visits")
    assert [get(page)[0] for page in pages] == [404] * len(pages)
    query(f"INSERT INTO account_roles VALUES ('{account}', 'super_admin')")
    for path, public, key, content in routes:
        body = {"baseRevision": 0, key: content}
        assert post(path, body, Origin="http://outside.invalid")[0] == 403 and post(path, body, **{"Sec-Fetch-Site": "cross-site"})[0] == 403
        for wrong in ("", "{", {}, {"baseRevision": 0}, {"baseRevision": 0, key: {}}, {"baseRevision": "0", key: content}, {"baseRevision": -1, key: content}):
            assert post(path, wrong)[0] == 400, (path, wrong)
        assert post(path, "x" * (40000 if path == ARGOS else 270000))[0] == 413
        assert get(public, signed=False) == (200, {"v": 1, "revision": 0, "content": {}}), public
    assert query("SELECT count(*) FROM map_course_versions") == "0"
    print("권한과 입력: 로그인 없음 401, 다른 역할 403과 404, 다른 출처 403, 틀린 값 400, 큰 본문 413, 저장된 행 0.")

    changed = copy.deepcopy(argos)
    changed.update(origin="itaewon", autoSeconds=20)
    changed["plans"]["short"] = ["euljiro_3ga", "itaewon", "hongdae_daeheung", "daeheung_dong", "sillim_dong"]
    changed["waves"][0]["first"] = [2, 1, 1, 0]
    listed = copy.deepcopy(tours)
    listed["tours"].reverse()
    listed["tours"][0].update(title=MARKUP, intro="소개", until="2027-01-31")
    listed["tours"][1]["shown"] = False
    listed["tours"][2]["stops"].reverse()
    bad = copy.deepcopy(argos)
    bad["plans"]["short"] = ["euljiro_3ga", "sillim_dong"]
    status, value = post(ARGOS, {"baseRevision": 0, "course": bad})
    assert status == 400 and [error["field"] for error in value["errors"]] == ["plans.short"], value
    own = {"id": "own-checkcheck1", "own": True, "set": {"kind": "event", "title": {"ko": MARKUP}, "start": "2026-12-01", "end": "2026-12-31", "at": [37.5663, 126.9779]}}
    edited = {"events": [own, {"id": "seoul-check", "hidden": True, "set": {"title": {"ko": "고친 이름", "en": ""}, "fee": None}}], "places": []}
    for name, wrong in (("link", "javascript:alert(1)"), ("at", [35.1, 129.0]), ("end", "2026-02-30"), ("title", {"en": "no Korean"})):
        status, value = post(SIGHTS, {"baseRevision": 0, "list": {"events": [{**own, "set": {**own["set"], name: wrong}}], "places": []}})
        assert status == 400 and [error["field"] for error in value["errors"]] == [f"events.own-checkcheck1.{name}"], value
    for (path, public, key, first), content in zip(routes, (changed, listed, edited)):
        assert post(path, {"baseRevision": 0, key: {**content, "later": 1}}) == (201, {"revision": 1}), path
        assert post(path, {"baseRevision": 0, key: content}) == (409, {"code": "COURSE_CHANGED"}), path
        start = db_log.stat().st_size
        status, headers, sent = send("GET", public, signed=False)
        # 장소의 순서를 바꾼 코스 하나에만 걷는 길이 붙는다.
        walked = [row.pop("route") for row in sent["content"].get("tours", []) if "route" in row]
        assert (status, sent) == (200, {"v": 1, "revision": 1, "content": content}), sent
        assert [[stop["name"] for stop in route] for route in walked] == ([content["tours"][2]["stops"]] if path == TOURS else [])
        assert all(stop["metres"] > 0 and stop["path"] is not None for route in walked for stop in route[1:])
        assert headers["cache-control"] == "public, max-age=60" and "set-cookie" not in headers, headers
        for tag in (headers["etag"], "W/" + headers["etag"]):
            assert send("GET", public, signed=False, **{"If-None-Match": tag})[0] == 304
        added = db_log.read_bytes()[start:].decode(errors="replace")
        assert "statement:" not in added and "execute " not in added, "게임이 읽는 주소가 DB를 읽었습니다:\n" + added[:500]
        assert post(path, {"baseRevision": 1, key: first}) == (201, {"revision": 2})
        assert get(public, signed=False)[1] == {"v": 1, "revision": 2, "content": first}
        status, page = get(path)
        assert status == 200 and page["revision"] == 2 and [row["revision"] for row in page["versions"]] == [2, 1]
        if path != ARGOS:  # 큰 목록의 판본은 고른 것만 내용을 준다.
            assert "list" not in page["versions"][1] and get(path + "?revision=1") == (200, {"revision": 1, "list": content})
            assert get(path + "?revision=9")[0] == 404 and get(path + "?revision=x")[0] == 400
        else:
            # 운영 화면은 만든 코스와 새 장소의 칸이 없던 저장본에 빈 칸 넷을 채워 읽는다(src/shared/argos-course/own.mjs). 공개 주소와 DB에는 채우지 않는다.
            assert page["versions"][1][key] == {**content, "places": [], "courses": [], "hidden": [], "legs": {}}, page["versions"][1][key]
    print("저장 201, 낡은 판본 409, 공개 주소가 저장한 값을 바로 줌, 로그인·DB 조회 없음, 304, 앞 판본으로 되돌리기.")

    # 만든 코스와 새 장소. 이 칸을 모르던 서버는 버리고 저장해 공개 주소에서 사라진다.
    halt = {"id": "own_place001", "name": MARKUP[:20].strip(), "words": {"en": "Test Station"}, "tier": "CORE", "coords": {"lat": 37.5547, "lng": 126.9707}, "radiusM": 300, "scanSec": 4, "roadM": 40}
    line = {"id": "own_course01", "name": "시험 코스", "shown": True, "stops": ["euljiro_3ga", halt["id"], "hongdae_daeheung", "daeheung_dong", "sillim_dong"]}
    grown = {**argos, "autoPlan": line["id"], "places": [halt], "courses": [line], "hidden": ["long"], "legs": {line["id"]: [3100, 5600, 2300, 11000]}}
    for field, wrong in ((f"{line['id']}.stops", {"legs": {}}), (f"{line['id']}.stops", {"legs": {line["id"]: [3100, 10, 2300, 11000]}}), (f"{halt['id']}.coords", {"places": [{**halt, "roadM": 290}]}),
                         (f"{line['id']}.name", {"courses": [{**line, "name": ""}]}), ("autoPlan", {"courses": [{**line, "shown": False}]})):
        status, value = post(ARGOS, {"baseRevision": 2, "course": {**grown, **wrong}})
        assert status == 400 and [error["field"] for error in value["errors"]] == [field], (field, value)
    assert post(ARGOS, {"baseRevision": 2, "course": {**grown, "later": 1}}) == (201, {"revision": 3})
    assert get("/api/map/argos-course", signed=False)[1] == {"v": 1, "revision": 3, "content": grown}
    slots = get("/api/admin/argos-copy?kind=talk")[1]["places"]
    assert slots == [{"id": halt["id"], "name": halt["name"], "tier": "CORE"}], slots
    assert post(ARGOS, {"baseRevision": 3, "course": argos}) == (201, {"revision": 4})
    assert get("/api/map/argos-course", signed=False)[1]["content"] == argos and get("/api/admin/argos-copy?kind=talk")[1]["places"] == []
    print("게임모드 코스: 재지 않은 길·끊긴 길·찻길에서 먼 장소·빈 이름·숨긴 자동 투입 400, 만든 코스와 새 장소가 공개 주소와 문구 화면의 자리에 나옴, 앞 판본으로 되돌리면 빠짐.")

    places = json.loads((ROOT / "src/shared/seoul-tours/links.json").read_text())[0]["stops"][:2]
    made = {"id": "own-check01", "title": MARKUP, "intro": "", "words": {"en": {"title": "Test walk"}}, "shown": True, "from": "", "until": "", "by": "중구", "stops": places}
    straight = {**made, "stops": [*places, {"name": "시험 자리", "at": [37.5712, 126.9769], "path": [], "metres": 640}]}
    status, value = post(TOURS, {"baseRevision": 2, "list": {"tours": [straight]}})
    assert status == 400 and [error["field"] for error in value["errors"]] == ["own-check01.stops"] and f"{places[1]['name']}에서 시험 자리까지" in value["errors"][0]["message"], value
    assert post(TOURS, {"baseRevision": 2, "list": {"tours": [made, *tours["tours"][1:]], "removed": [tours["tours"][0]["id"]]}}) == (201, {"revision": 3})
    sent = get("/api/map/tours", signed=False)[1]["content"]
    assert sent["removed"] == [tours["tours"][0]["id"]] and len(sent["tours"]) == len(tours["tours"]) and sent["tours"][0]["stops"][1]["metres"] > 0, sent["tours"][0]
    page = get(TOURS)[1]
    assert page["list"]["tours"][0] == made and all("list" not in row and "content" not in row for row in page["versions"]), page["list"]["tours"][0]
    assert get(TOURS + "?revision=99") == (404, {"code": "VERSION_NOT_FOUND"}) and get(TOURS + "?revision=x")[0] == 400 and get(TOURS + "?revision=1", signed=False)[0] == 401
    print("관광코스: 두 곳을 그냥 이은 길 400, 만들기와 지우기 201, 공개 주소에 걷는 길이 붙음, 고른 판본 하나만 내용을 줌.")

    signal = {"id": str(uuid.uuid4()), "step": "open", "device": "phone", "source": "direct"}
    agent = {"User-Agent": "Mozilla/5.0 Safari"}
    for step in ("open", "explore", "battle"):
        assert post("/api/visits", {**signal, "step": step}, signed=False, **agent)[0] == 204
    assert post("/api/visits", {**signal, "id": str(uuid.uuid4())}, signed=False, **{"User-Agent": "curl/8"})[0] == 204
    assert post("/api/visits", signal, signed=False, Origin="http://outside.invalid", **agent)[0] == 403
    assert post("/api/visits", {**signal, "step": "x"}, signed=False, **agent)[0] == 400
    status, page = get("/admin/visits?days=7")
    assert status == 200 and "DAU · 오늘" in page and signal["id"] not in page and "이름이 봇이나 프로그램" in page
    for name in pages:
        status, page = get(name)
        assert status == 200 and MARKUP not in page, name
    assert get("/admin/audit?from=2026-99-99")[0] == 200 and get("/admin/audit?from=2026-02-30")[0] == 200
    assert get("/admin/members?q=%00") == get("/admin/buildings?q=%00") == (400, {"code": "INVALID_TEXT"})
    print("방문 신호 204·403·400, 통계 화면에 번호 없음, 화면의 HTML은 글자, 틀린 감사 날짜 200, NUL 글자 400.")

    for sql in ("INSERT INTO map_course_versions VALUES ('argos', 9, '{}', gen_random_uuid())", "DELETE FROM map_course_versions", "UPDATE map_course_versions SET revision = 9"):
        done = web_query(sql)
        assert done.returncode != 0 and "permission denied" in done.stderr, (sql, done.stderr)
    other = str(uuid.uuid4())
    query(f"INSERT INTO accounts VALUES ('{other}')")
    assert web_query(f"SELECT outcome FROM save_map_course('{other}', 'argos', 2, '{{}}')").stdout.strip() == "forbidden"
    assert web_query(f"SELECT outcome FROM save_map_course('{account}', 'gwangju', 0, '{{}}')").stdout.strip() == "invalid"
    # 기준 판본은 위에서 저장한 마지막 판본이다.
    for name, base, size, outcome in (("argos", 4, 24100, "invalid"), ("tours", 3, 190000, "saved"), ("sights", 2, 190000, "saved"), ("sights", 3, 200100, "invalid")):
        done = web_query(f"SELECT outcome FROM save_map_course('{account}', '{name}', {base}, jsonb_build_object('x', repeat('x', {size})))")
        assert done.stdout.strip() == outcome, (name, size, done.stdout, done.stderr)
    print("DB: 웹 역할의 직접 쓰기 거절, 최고관리자가 아닌 계정과 모르는 이름의 저장 거절, 종류마다 다른 크기 상한.")
    check_course_limits(get, post, query, web_query, account, argos, tours)


if __name__ == "__main__":
    host.checks = checks
    host.main()
