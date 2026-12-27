"""지도 코스 조절(070)과 방문 통계의 API와 화면: 최고관리자만 읽고 쓰며, 틀린 값과 다른 출처를 거부하고, 저장한 값이 게임이 읽는 주소까지
가는지 본다. 일회용 DB와 로컬 저장소, 서버를 띄워 확인하고 운영 DB에는 접속하지 않는다. `python3 verification/check_map_courses.py`"""
import copy
import json
import os
from pathlib import Path
import uuid

import check_argos_copy as host

ROOT = Path(__file__).resolve().parent.parent
ARGOS, TOURS = "/api/admin/argos-course", "/api/admin/tours"
MARKUP = "<img src=x onerror=alert(1)>"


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
    routes = [(ARGOS, "/api/map/argos-course", "course", argos), (TOURS, "/api/map/tours", "list", tours)]
    for path, _, key, content in routes:
        body = {"baseRevision": 0, key: content}
        assert get(path, signed=False)[0] == post(path, body, signed=False)[0] == 401, path
        assert get(path) == post(path, body) == (403, {"code": "SUPER_ADMIN_REQUIRED"}), path
    pages = ("/admin/argos-course", "/admin/tours", "/admin/visits")
    assert [get(page)[0] for page in pages] == [404] * 3
    query(f"INSERT INTO account_roles VALUES ('{account}', 'super_admin')")
    for path, public, key, content in routes:
        body = {"baseRevision": 0, key: content}
        assert post(path, body, Origin="http://outside.invalid")[0] == 403 and post(path, body, **{"Sec-Fetch-Site": "cross-site"})[0] == 403
        for wrong in ("", "{", {}, {"baseRevision": 0}, {"baseRevision": 0, key: {}}, {"baseRevision": "0", key: content}, {"baseRevision": -1, key: content}):
            assert post(path, wrong)[0] == 400, (path, wrong)
        assert post(path, "x" * 300_000)[0] == 413
        assert get(public, signed=False) == (200, {"v": 1, "revision": 0, "content": {}}), public
    assert query("SELECT count(*) FROM map_course_versions") == "0"
    print("권한과 입력: 로그인 없음 401, 다른 역할 403과 404, 다른 출처 403, 틀린 값 400, 큰 본문 413, 저장된 행 0.")

    changed = copy.deepcopy(argos)
    changed.update(origin="itaewon", autoSeconds=20)
    changed["plans"]["short"] = ["euljiro_3ga", "itaewon", "hongdae_daeheung", "sillim_dong"]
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
    for (path, public, key, first), content in zip(routes, (changed, listed)):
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
        # 관광코스의 판본은 고른 것 하나만 내용을 준다.
        assert (get(path + "?revision=1")[1] if path == TOURS else page["versions"][1])[key] == content
    print("저장 201, 낡은 판본 409, 공개 주소가 저장한 값을 바로 줌, 로그인·DB 조회 없음, 304, 앞 판본으로 되돌리기.")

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
    print("DB: 웹 역할의 직접 쓰기 거절, 최고관리자가 아닌 계정과 모르는 이름의 저장 거절.")


if __name__ == "__main__":
    host.checks = checks
    host.main()
