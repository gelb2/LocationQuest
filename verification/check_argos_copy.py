"""아르고스 문구(068)의 DB 함수와 API: 최고관리자만 읽고 쓰며, 틀린 자료와 큰 파일을 거부하고, 내보낸 파일은 로그인과 DB 조회 없이
읽힌다. 일회용 DB와 로컬 저장소, 서버를 띄워 확인하고 운영 DB에는 접속하지 않는다. `python3 verification/check_argos_copy.py`
빌드(.next/BUILD_ID)가 있으면 `next start`, 없으면 `next dev`로 띄운다."""
from contextlib import closing
import importlib.util
from http.client import HTTPConnection
import json
import os
from pathlib import Path
import secrets
import shutil
import signal
import socket
import subprocess
import tempfile
import time
import uuid

from check_runtime_roles import WEB_ROLE, provision_runtime_roles

ROOT = Path(__file__).resolve().parent.parent
API = "/api/admin/argos-copy"
PUBLIC = "/api/map/argos-copy"
MARKUP = "<img src=x onerror=alert(1)>"


def checks(request, query, web_query, origin, account, db_log):
    cookie = None

    def send(method, path, body=None, signed=True, **headers):
        if signed:
            headers = {"Cookie": cookie, **headers}
        if method == "POST":
            headers = {"Origin": origin, "Content-Type": "application/json", **headers}
        raw = body if body is None or isinstance(body, (str, bytes)) else json.dumps(body)
        status, found, value = request(method, path, raw, **headers)
        text = value.decode("utf-8", "replace")
        return status, found, (json.loads(text) if text.startswith("{") else text)

    def post(path, body, **kw):
        status, _, value = send("POST", path, body, **kw)
        return status, value

    def get(path, **kw):
        status, _, value = send("GET", path, **kw)
        return status, value

    status, headers, _ = request("POST", "/api/local-session", None, Origin=origin, Authorization="Bearer " + os.environ["LQ_CHECK_SECRET"])
    assert status == 200, status
    cookie = next(value.split(";", 1)[0] for name, value in headers.items() if name.lower() == "set-cookie")
    query(f"INSERT INTO accounts VALUES ('{account}') ON CONFLICT DO NOTHING")
    query(f"DELETE FROM account_roles WHERE account_id = '{account}'")
    query(f"INSERT INTO account_roles VALUES ('{account}', 'place_admin')")

    reads = [API, API + "?kind=talk", API + "/export?format=json", API + "/export?kind=talk&format=json", API + "/history?id=river"]
    writes = [API, API + "/bulk", API + "/import?format=json", API + "/restore", API + "/publish"]
    item = {"situation": "TANK_CRUSH", "countries": ["KOR"], "channel": {"ko": "시험"}, "text": {"ko": MARKUP}}
    body = {"baseVersion": 0, "status": "approved", "item": item}
    # 로그인이 없으면 401, 다른 역할이면 403, 최고관리자라도 다른 출처의 쓰기는 403
    for path in reads:
        assert get(path, signed=False)[0] == 401, path
        assert get(path) == (403, {"code": "SUPER_ADMIN_REQUIRED"}), path
    for path in writes:
        assert post(path, body, signed=False)[0] == 401, path
        assert post(path, body) == (403, {"code": "SUPER_ADMIN_REQUIRED"}), path
    assert get("/admin/argos-copy")[0] == get("/admin/argos-copy/talk")[0] == 404
    query(f"INSERT INTO account_roles VALUES ('{account}', 'super_admin')")
    for path in writes:
        assert post(path, body, Origin="http://outside.invalid")[0] == 403, path
        assert send("POST", path, body, **{"Sec-Fetch-Site": "cross-site"})[0] == 403, path
    assert query("SELECT count(*) FROM argos_copy_versions") == "0"
    print("권한: 로그인 없음 401, 다른 역할 403, 다른 출처의 쓰기 403, 저장된 행 0.")

    # 잘못된 자료
    for wrong in ({"situation": "NOPE"}, {"channel": {"ko": "가" * 81}}, {"text": {"ko": "가" * 1001}}, {"text": {"ko": "가" * 236}}, {"genre": "ads"}, {"priority": 10}, {"text": {}}, {"countries": []}):
        status, value = post(API, {**body, "item": {**item, **wrong}})
        assert status == 400 and value["code"] == "INVALID_ITEM" and value["errors"], (wrong, status, value)
    # 빈 본문과 번호 없는 요청은 서버 오류가 아니라 400이다 (check_operator_roles.py의 호출 방식)
    for path in writes[:-1]:
        assert post(path, "")[0] == 400, path
    assert get(API + "/history") == (400, {"code": "INVALID_ID"})
    assert post(API, {**body, "id": "not-allowed"}) == (400, {"code": "INVALID_ID"})
    assert post(API, {**body, "status": "live"}) == (400, {"code": "INVALID_STATUS"})
    assert post(API, {**body, "baseVersion": "0"}) == (400, {"code": "INVALID_VERSION"})
    assert post(API, "x" * 70000)[0] == 413
    assert post(API + "/import?format=xml", "{}")[0] == 400
    assert post(API + "/import?format=json", "{")[0] == 400
    assert post(API + "/import?format=json", b"x" * (2 * 1024 * 1024 + 1))[0] == 413
    many = [{"id": f"c-many-{i}", "situation": "river", "channel": {"ko": "a"}, "text": {"ko": "b"}} for i in range(501)]
    status, value = post(API + "/import?format=json", {"items": many})
    assert status == 400 and "500개까지" in value["errors"][0]["messages"][0], value
    status, value = post(API + "/import?format=json", {"items": [many[0], {"id": "c-bad", "situation": "NOPE"}, many[0]]})
    assert status == 400 and [row["row"] for row in value["errors"]] == [2, 3], value
    assert query("SELECT count(*) FROM argos_copy_versions") == "0"
    print("잘못된 자료: 상황·길이·종류·숫자·번호·승인 상태 400, 본문 64KB·파일 2MB 413, 501개와 틀린 줄이 섞인 파일은 저장 0.")

    # 저장, 충돌, 올리기, 되돌리기, 여러 개 바꾸기
    status, saved = post(API, body)
    assert status == 201 and saved["version"] == 1 and saved["id"].startswith("c-"), (status, saved)
    mine = saved["id"]
    assert post(API, {**body, "id": mine}) == (409, {"code": "COPY_CHANGED"})
    stage = {"id": "STAGE_1", "baseVersion": 0, "status": "approved", "item": {"text": {"ko": "고친 본문", "en": "Edited"}}}
    assert post(API, stage) == (201, {"id": "STAGE_1", "version": 1})
    rows = ('id,situation,countries,channel_ko,text_ko,channel_de,text_de,status\n'
            'c-up-1,river,,채널,"=첫 줄, 쉼표",Kanal,Text,approved\n'
            'c-up-2,TANK_CRUSH,KOR USA,채널,대기 문구,,,\n')
    assert post(API + "/import?format=csv", rows) == (201, {"added": 2, "changed": 0, "unchanged": 0})
    assert post(API + "/import?format=csv", rows) == (201, {"added": 0, "changed": 0, "unchanged": 2})
    assert query("SELECT status || origin FROM argos_copy_versions WHERE item_id = 'c-up-2'") == "pendingupload"
    total = len(json.loads((ROOT / "src/shared/argos-copy/defaults.json").read_text())) + 3
    status, listed = get(API)
    by_id = {row["id"]: row for row in listed["items"]}
    assert status == 200 and len(listed["items"]) == total and listed["release"] is None and listed["changed"], (status, len(listed["items"]))
    assert by_id["c-up-1"]["item"]["text"]["ko"]["text"] == "=첫 줄, 쉼표" and by_id["STAGE_1"]["item"]["text"]["ko"]["text"] == "고친 본문"
    assert by_id["STAGE_1"]["item"]["text"]["ja"]["text"], "고치지 않은 언어는 저장소 문구다"

    status, value = post(API, {**stage, "baseVersion": 1, "item": {"text": {"ko": "두 번째"}}})
    assert status == 201 and value["version"] == 2, value
    assert post(API + "/restore", {"id": "STAGE_1", "version": 1, "baseVersion": 2}) == (201, {"id": "STAGE_1", "version": 3})
    assert post(API + "/restore", {"id": "STAGE_1", "version": 1, "baseVersion": 2}) == (409, {"code": "COPY_CHANGED"})
    status, value = get(API + "/history?id=STAGE_1")
    assert [row["origin"] for row in value["versions"]] == ["restore", "operator", "operator"], value
    assert value["versions"][0]["item"]["text"]["ko"]["text"] == "고친 본문"
    assert post(API + "/bulk", {"change": "off", "items": [{"id": "river", "baseVersion": 0}]}) == (200, {"changed": 1})
    assert post(API + "/bulk", {"change": "approve", "items": [{"id": mine, "baseVersion": 1}]}) == (200, {"changed": 0})
    assert post(API + "/bulk", {"change": "approve", "items": [{"id": "c-up-2", "baseVersion": 9}]}) == (409, {"code": "COPY_CHANGED"})

    # 끄기와 켜기는 승인한 본문만 바꾼다. 승인을 기다리는 본문은 대기로 남고 게임에 나가지 않는다
    ready = {"baseVersion": 0, "status": "approved", "item": {**item, "text": {"ko": "승인한 본문"}}}
    status, saved = post(API, ready)
    assert status == 201, saved
    held = saved["id"]
    assert post(API, {**ready, "id": held, "baseVersion": 1, "status": "pending", "item": {"text": {"ko": "승인 전 본문"}}}) == (201, {"id": held, "version": 2})
    approved_text = f"SELECT content->'text'->'ko'->>'text' || ' ' || (content->>'enabled') FROM argos_copy_versions WHERE item_id = '{held}' AND status = 'approved' ORDER BY version DESC LIMIT 1"
    last = f"SELECT version || ' ' || status || ' ' || (content->'text'->'ko'->>'text') || ' ' || (content->>'enabled') FROM argos_copy_versions WHERE item_id = '{held}' ORDER BY version DESC LIMIT 1"
    assert post(API + "/bulk", {"change": "off", "items": [{"id": held, "baseVersion": 2}]}) == (200, {"changed": 1})
    assert (query(approved_text), query(last)) == ("승인한 본문 false", "4 pending 승인 전 본문 false")
    assert post(API + "/bulk", {"change": "on", "items": [{"id": held, "baseVersion": 2}]}) == (409, {"code": "COPY_CHANGED"})
    assert post(API + "/bulk", {"change": "on", "items": [{"id": held, "baseVersion": 4}]}) == (200, {"changed": 1})
    assert (query(approved_text), query(last)) == ("승인한 본문 true", "6 pending 승인 전 본문 true")
    assert post(API + "/bulk", {"change": "on", "items": [{"id": held, "baseVersion": 6}]}) == (200, {"changed": 0})
    # 대기인 문구에는 게임에 나가는 글이 따로 딸려 온다. 승인한 문구를 목록에서 대기로 돌리는 길은 없다: 돌려도 게임에는 승인한 글이 계속 나간다
    row = next(row for row in get(API)[1]["items"] if row["id"] == held)
    assert (row["status"], row["item"]["text"]["ko"]["text"]) == ("pending", "승인 전 본문"), row
    assert (row["live"]["version"], row["live"]["item"]["text"]["ko"]["text"]) == (5, "승인한 본문"), row
    rows = {row["id"]: row for row in get(API)[1]["items"]}
    assert rows["c-up-2"]["live"] is None and "live" not in rows[mine], rows["c-up-2"]
    assert post(API + "/bulk", {"change": "pending", "items": [{"id": mine, "baseVersion": 1}]}) == (400, {"code": "INVALID_REQUEST"})
    # 승인한 적이 없는 새 문구는 꺼도 켜도 대기다
    assert post(API + "/bulk", {"change": "off", "items": [{"id": "c-up-2", "baseVersion": 1}]}) == (200, {"changed": 1})
    assert post(API + "/bulk", {"change": "on", "items": [{"id": "c-up-2", "baseVersion": 2}]}) == (200, {"changed": 1})
    assert query("SELECT string_agg(DISTINCT status, ',') FROM argos_copy_versions WHERE item_id = 'c-up-2'") == "pending"
    total += 1
    print("대기 문구 끄고 켜기: 승인한 본문만 꺼지고 켜지며 대기 본문은 대기로 남음.")

    # 내려받기: 수식으로 시작하는 칸은 글자로 남는다
    status, headers, value = send("GET", API + "/export?format=csv")
    header = {name.lower(): found for name, found in headers.items()}
    assert status == 200 and header["content-disposition"] == 'attachment; filename="argos-copy.csv"' and "'=첫 줄" in value, (status, header)
    status, exported = get(API + "/export?format=json")
    assert status == 200 and len(exported["items"]) == total
    assert post(API + "/import?format=json", exported) == (201, {"added": 0, "changed": 0, "unchanged": total})
    print("저장 201, 같은 판본 재저장 409, CSV 올리기, 다시 올리기 변화 0, 되돌리기, 끄기, 내려받은 파일 다시 올리기 변화 0.")

    # 운영 화면은 문구를 글자로만 넣는다. 목록 첫 쪽에 보이는 저장소 문구에 태그를 적어 보고 되돌린다
    first = {"id": "NEWS_INTRO_WASHINGTON", "baseVersion": 0, "status": "approved", "item": {"text": {"ko": MARKUP}}}
    assert post(API, first) == (201, {"id": "NEWS_INTRO_WASHINGTON", "version": 1})
    status, page = get("/admin/argos-copy")
    assert status == 200 and "아르고스 문구" in page and "게임에 내보내기" in page, status
    assert MARKUP not in page and "&lt;img src=x onerror=alert(1)&gt;" in page, "HTML이 글자로 보여야 합니다"
    assert post(API, {"id": "NEWS_INTRO_WASHINGTON", "baseVersion": 1, "reset": True}) == (201, {"id": "NEWS_INTRO_WASHINGTON", "version": 2})

    # 내보내기 전에는 빈 목록, 내보낸 뒤에는 승인한 문구만. 로그인과 DB 조회가 없다
    status, headers, empty = send("GET", PUBLIC, signed=False)
    assert status == 200 and empty == {"v": 1, "revision": 0, "items": [], "talks": []}, (status, empty)
    assert post(API + "/publish", {}) == (201, {"revision": 1, "items": 5})
    assert "execute" in db_log.read_text(errors="replace"), "DB 기록에 문장이 남지 않아 0건 확인이 성립하지 않습니다"
    start = db_log.stat().st_size
    status, headers, sent = send("GET", PUBLIC, signed=False)
    header = {name.lower(): found for name, found in headers.items()}
    assert status == 200 and header["cache-control"] == "public, max-age=60" and "set-cookie" not in header, (status, header)
    assert sent["revision"] == 1 and sorted(entry["id"] for entry in sent["items"]) == sorted(["STAGE_1", mine, held, "c-up-1", "river"]), sent
    assert next(entry for entry in sent["items"] if entry["id"] == held)["text"]["ko"]["text"] == "승인한 본문"
    assert next(entry for entry in sent["items"] if entry["id"] == "river") == {"id": "river", "situation": "river", "off": True}
    allowed = {"id", "situation", "genre", "atSec", "seconds", "weight", "priority", "gap", "once", "countries", "text", "off"}
    assert all(set(entry) <= allowed for entry in sent["items"]), sent
    assert account not in json.dumps(sent) and not any(words in json.dumps(sent, ensure_ascii=False) for words in ("대기 문구", "승인 전 본문"))
    assert send("GET", PUBLIC, signed=False, **{"If-None-Match": header["etag"]})[0] == 304
    assert send("GET", PUBLIC, signed=False, **{"If-None-Match": "W/" + header["etag"].removeprefix("W/")})[0] == 304
    added = db_log.read_bytes()[start:].decode(errors="replace")
    assert "statement:" not in added and "execute " not in added, "게임이 읽는 주소가 DB를 읽었습니다:\n" + added[:500]
    assert post(PUBLIC, {}, signed=False)[0] == 405
    assert get(API)[1]["changed"] is False
    print("운영 화면은 HTML을 글자로 보임. 공개 주소: 로그인·DB 조회 없음, max-age=60, 304, 승인한 5개만, 운영자 정보 없음.")

    talks(post, get, send, query)

    # 웹 역할은 표를 직접 쓰지 못하고, 함수는 최고관리자가 아니면 거절한다
    for sql in ("INSERT INTO argos_copy_versions VALUES ('c-x', 1, '{}', 'approved', 'operator', gen_random_uuid())",
                "DELETE FROM argos_copy_versions", "UPDATE argos_copy_releases SET item_count = 0"):
        done = web_query(sql)
        assert done.returncode != 0 and "permission denied" in done.stderr, (sql, done.stderr)
    other = str(uuid.uuid4())
    query(f"INSERT INTO accounts VALUES ('{other}')")
    call = f"""SELECT outcome FROM save_argos_copy('{other}', 'operator', '[{{"id":"c-x","base":0,"status":"approved","content":{{"situation":"river"}}}}]')"""
    assert web_query(call).stdout.strip() == "forbidden"
    assert web_query(f"SELECT outcome FROM record_argos_copy_release('{other}', 1, 0)").stdout.strip() == "forbidden"
    print("DB: 웹 역할의 직접 쓰기 거절, 최고관리자가 아닌 계정의 저장·내보내기 거절.")


def talks(post, get, send, query):
    """말풍선·로그 문구: 더하기, 고치기, 지우기, 되살리기, 채워 넣는 자리, 올리고 내려받기, 내보내기."""
    listing, count = API + "?kind=talk", "SELECT count(*) FROM argos_copy_versions"
    base = json.loads((ROOT / "src/shared/argos-copy/talk-defaults.json").read_text())
    status, listed = get(listing)
    rows = {row["id"]: row for row in listed["items"]}
    assert status == 200 and list(rows) == [row["id"] for row in base], status
    assert not any(row["id"] in rows for row in get(API)[1]["items"]), "두 목록은 서로 섞이지 않는다"
    bridge = rows["talk.water_bridge"]["item"]["blocks"]

    def change(lang, text):
        return [{**block, "text": {**block["text"], **({lang: text} if "{BRIDGE}" in block["text"]["ko"] else {})}} for block in bridge]

    before = query(count)
    for lang, name in (("ko", "한국어"), ("en", "영어"), ("ja", "일본어"), ("de", "독일어")):
        status, value = post(API, {"id": "talk.water_bridge", "baseVersion": 0, "status": "approved", "item": {"blocks": change(lang, "x")}})
        assert status == 400 and value["code"] == "INVALID_ITEM" and f"{name}: 채워 넣는 자리 {{BRIDGE}} 빠짐" in value["errors"], (lang, value)
    line = {"kind": "line", "text": {"ko": MARKUP}}
    for item in ({"slot": "signal", "blocks": [line]}, {"slot": "nope", "blocks": [line]}, {"slot": "memory", "blocks": []}, {"slot": "memory", "blocks": [{"kind": "user", "text": {"ko": "a"}}]}):
        assert post(API, {"kind": "talk", "baseVersion": 0, "status": "approved", "item": item})[0] == 400, item
    assert post(API, {"kind": "x", "baseVersion": 0, "status": "approved", "item": {}}) == (400, {"code": "INVALID_KIND"})
    assert post(API, {"id": "talk.nope", "baseVersion": 0, "status": "approved", "item": {}}) == (400, {"code": "INVALID_ID"})
    assert post(API, {"id": "talk.who_user", "baseVersion": 0, "remove": True}) == (400, {"code": "COPY_FIXED"})
    assert post(API + "/bulk", {"change": "remove", "items": [{"id": "talk.signal", "baseVersion": 0}, {"id": "talk.who_user", "baseVersion": 0}]}) == (400, {"code": "COPY_FIXED"})
    assert query(count) == before

    # 더하기, 고치기, 지우기, 기록에서 되살리기
    memory = {"kind": "talk", "baseVersion": 0, "status": "approved", "item": {"slot": "memory", "blocks": [line, {"kind": "own", "text": {"ko": "> 혼잣말"}}]}}
    status, saved = post(API, memory)
    assert status == 201 and saved["id"].startswith("t-") and saved["version"] == 1, saved
    mine = saved["id"]
    assert post(API, {"id": mine, "baseVersion": 1, "remove": True}) == (201, {"id": mine, "version": 2})
    assert next(row for row in get(listing)[1]["items"] if row["id"] == mine)["item"]["deleted"] is True
    assert mine not in json.dumps(get(API + "/export?kind=talk&format=json")[1])
    assert post(API + "/restore", {"id": mine, "version": 1, "baseVersion": 2}) == (201, {"id": mine, "version": 3})
    assert get(API + "/history?id=" + mine)[1]["versions"][0]["item"]["deleted"] is False
    place = "talk.place_sillim_dong"
    assert post(API, {"id": place, "baseVersion": 0, "status": "approved", "item": {"blocks": []}}) == (201, {"id": place, "version": 1})
    assert post(API, {"id": "talk.signal", "baseVersion": 0, "remove": True}) == (201, {"id": "talk.signal", "version": 1})
    assert post(API, {"id": "talk.signal", "baseVersion": 1, "reset": True}) == (201, {"id": "talk.signal", "version": 2})
    assert post(API, {"id": "talk.water_bridge", "baseVersion": 0, "status": "approved", "item": {"blocks": change("ko", "> 고친 {BRIDGE}")}})[0] == 201
    assert post(API, {"id": "talk.reply.1", "baseVersion": 0, "status": "pending", "item": {"blocks": [{"kind": "own", "text": {"ko": "> 승인 전 답"}}]}})[0] == 201
    # 티커 문구도 지운다
    assert post(API, {"id": "STAGE_2", "baseVersion": 0, "remove": True}) == (201, {"id": "STAGE_2", "version": 1})

    status, exported = get(API + "/export?kind=talk&format=json")
    size = len(base) + 1
    assert status == 200 and len(exported["items"]) == size
    assert post(API + "/import?kind=talk&format=json", exported) == (201, {"added": 0, "changed": 0, "unchanged": size})
    status, headers, sheet = send("GET", API + "/export?kind=talk&format=csv")
    assert status == 200 and post(API + "/import?kind=talk&format=csv", sheet) == (201, {"added": 0, "changed": 0, "unchanged": size})
    status, value = post(API + "/import?kind=ticker&format=json", {"items": [{"id": mine}]})
    assert status == 400 and value["errors"][0]["id"] == mine, value

    status, page = get("/admin/argos-copy/talk?slot=memory")
    assert status == 200 and "말풍선과 로그" in page and "<select" not in page, status
    status, page = get("/admin/argos-copy/talk?find=" + mine)
    assert status == 200 and MARKUP not in page and "&lt;img src=x onerror=alert(1)&gt;" in page, "HTML이 글자로 보여야 합니다"

    assert post(API + "/publish", {}) == (201, {"revision": 2, "items": 9})
    sent = get(PUBLIC, signed=False)[1]
    found = {entry["id"]: entry for entry in sent["talks"]}
    assert set(found) == {mine, place, "talk.water_bridge"}, found
    assert found[place] == {"id": place, "slot": "place_sillim_dong", "off": True}
    assert found[mine] == {"id": mine, "slot": "memory", "blocks": memory["item"]["blocks"]}
    assert {"id": "STAGE_2", "situation": "STAGE_2", "off": True} in sent["items"] and "승인 전 답" not in json.dumps(sent, ensure_ascii=False)
    assert get(listing)[1]["changed"] is False
    assert [(row["revision"], row["itemCount"]) for row in get(listing)[1]["releases"]] == [(2, 9), (1, 5)]
    status, page = get("/admin/argos-copy")
    assert status == 200 and "내보낸 기록" in page, status
    # 변경·접속 기록에서 저장한 문구와 내보내기를 찾는다
    status, audit = get("/api/admin/audit?kind=copy")
    assert status == 200 and {"publish", "operator approved", "upload pending", "restore approved", "approve pending"} <= {row["detail"] for row in audit["rows"]}, audit
    assert len(audit["rows"]) == min(50, int(query(count)) + 2), len(audit["rows"])
    print("말풍선·로그: 더하기, 고치기, 지우기, 되살리기, 저장소 문구로, 언어마다 채워 넣는 자리 400, 이름 지우기 400, JSON·CSV 다시 올리기 변화 0, 승인한 것만 내보냄.")


def main():
    # 운영 화면이 저장 충돌 뒤 새 판본 번호로 다시 보내는지
    subprocess.run(["node", "--test", "--test-reporter=dot", "src/features/manage-argos-copy/ui/copy-request.test.mjs"], cwd=ROOT, check=True, timeout=120)
    spec = importlib.util.spec_from_file_location("check_postgres", ROOT / "verification/check-postgres.py")
    cp = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(cp)
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
    origin = f"http://127.0.0.1:{port}"
    secret = os.environ["LQ_CHECK_SECRET"] = secrets.token_hex(32)
    account = str(uuid.uuid4())
    scratch = Path(tempfile.mkdtemp(prefix="lq-argos-copy-"))
    with cp.disposable_database(trace_sql=True) as pg_socket:
        env_pg = cp.with_postgres(cp.ENV, cp.PG_MAJOR)
        base = ["psql", "-XqAt", "-h", str(pg_socket), "-d", "postgres", "-v", "ON_ERROR_STOP=1"]

        def query(sql):
            return subprocess.check_output(base, input=sql, text=True, timeout=30, env=env_pg).strip()

        for migration in sorted((ROOT / "db/migrations").glob("[0-9][0-9][0-9]_*.sql")):
            query(migration.read_text())
        provision_runtime_roles(base, env_pg, quiet=True)

        def web_query(sql):
            return subprocess.run([*base, "-U", WEB_ROLE], input=sql, text=True, capture_output=True, timeout=30, env=env_pg)

        url = f"postgresql://{WEB_ROLE}@localhost/postgres?host={pg_socket}&application_name=locationquest-web"
        env = {**os.environ, "DATABASE_URL": url, "LOCATIONQUEST_LOCAL_ORIGIN": origin, "LOCATIONQUEST_LOCAL_SECRET": secret,
               "LOCATIONQUEST_LOCAL_ACCOUNT": account, "LOCATIONQUEST_LOCAL_FILES": str(scratch / "objects"),
               "LOCATIONQUEST_OPERATOR_KEY": secrets.token_urlsafe(32), "LOCATIONQUEST_OFFER_KEY": secrets.token_urlsafe(32),
               "LOCATIONQUEST_HEALTH_SECONDS": "0", "LOCATIONQUEST_CLEANUP": "off", "LOCATIONQUEST_FULL_GAME": "on", "NEXT_TELEMETRY_DISABLED": "1"}
        del env["LQ_CHECK_SECRET"]
        mode = ["start"] if (ROOT / ".next/BUILD_ID").exists() else ["dev", "--webpack"]
        # `next dev`는 AGENTS.md에 안내 문단을 덧붙인다. 끝나면 원래대로 둔다.
        guide = (ROOT / "AGENTS.md").read_bytes()
        with (scratch / "next.log").open("wb") as out:
            app = subprocess.Popen(["node", str(ROOT / "node_modules/.bin/next"), *mode, "--hostname", "127.0.0.1", "--port", str(port)],
                                   cwd=ROOT, stdout=out, stderr=subprocess.STDOUT, env=env, start_new_session=True)
        try:
            def request(method, path, body=None, **headers):
                with closing(HTTPConnection("127.0.0.1", port, timeout=180)) as client:
                    client.request(method, path, body=body.encode() if isinstance(body, str) else body, headers=headers)
                    response = client.getresponse()
                    return response.status, dict(response.getheaders()), response.read()

            for _ in range(600):
                assert app.poll() is None, (scratch / "next.log").read_text()[-2000:]
                try:
                    socket.create_connection(("127.0.0.1", port), timeout=1).close()
                    break
                except OSError:
                    time.sleep(0.2)
            try:
                checks(request, query, web_query, origin, account, Path(pg_socket).resolve() / "pg.log")
            except BaseException:
                print((scratch / "next.log").read_text(errors="replace")[-3000:])
                raise
        finally:
            # 이 파일이 띄운 서버의 프로세스 묶음만 끝낸다.
            os.killpg(app.pid, signal.SIGTERM)
            try:
                app.wait(timeout=10)
            except subprocess.TimeoutExpired:
                os.killpg(app.pid, signal.SIGKILL)
                app.wait(timeout=5)
            shutil.rmtree(scratch, ignore_errors=True)
            if (ROOT / "AGENTS.md").read_bytes() != guide:
                (ROOT / "AGENTS.md").write_bytes(guide)


if __name__ == "__main__":
    main()
