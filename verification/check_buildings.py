"""서울 건물 설정 API(S2): 발행 주소는 DB를 읽지 않고 캐시 헤더가 붙고, 운영 API는 장소 관리자만 쓰며, 저장·되돌리기·발행·되돌리기
발행이 설계서 13.3의 응답을 낸다. check-web.py의 서버에서 부르거나(check_buildings), 이 파일만 실행하면 일회용 DB와 서버를 따로 띄운다.
빌드(.next)가 먼저 있어야 한다. --editor를 주면 일회용 서버에서 장소 관리자의 브라우저 저장을 검사한다."""
import argparse
from contextlib import closing
from http.client import HTTPConnection
import json
import os
from pathlib import Path
import secrets
import shutil
import socket
import subprocess
import tempfile
import time
import uuid

ROOT = Path(__file__).resolve().parent.parent
KEY = "gis_buildings/11110000000001"
KEY_B = "osm/way/4242"
JPEG = bytes([0xFF, 0xD8, 0xFF, 0xE0]) + b"\0" * 64

AUTO_AND_PUBLISH = """
import pg from 'pg';
import { localStore } from './src/shared/server/evidence-store.mjs';
import { publishBuildings, writeAutoTile } from './src/shared/buildings/publish.mjs';
const store = localStore(process.env.LOCATIONQUEST_LOCAL_FILES);
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const auto = { v: 1, facade: { preset: 'brick-red', tone: 3 } };
const hash = await writeAutoTile({ store, city: 'seoul', tile: '-13_-2', buildings: { [process.env.KEY]: auto, [process.env.KEY_B]: auto } });
const done = await publishBuildings({ db: pool, store, city: 'seoul', actor: process.env.ACTOR, origin: 'pipeline', tiles: { '-13_-2': hash } });
await pool.end();
console.log(JSON.stringify({ revision: done.revision }));
"""

# 지도가 쓰는 코드로 설정을 읽는다. 배포 파일은 여기서 만들고, 발행 주소는 떠 있는 서버에 묻는다.
MAP_READS = """
import { gzipSync } from 'node:zlib';
import { loadBuildingSettings, publishedSettings } from './game-map/src/mapped/building-settings.js';
const { KEY, ORIGIN, TILE } = process.env, asked = [];
const deployed = {
  '/x/buildings/current.json': JSON.stringify({ v: 1, city: 'seoul', revision: 86, tiles: { [TILE]: 'abc' } }),
  [`/x/buildings/tiles/${TILE}-abc.json.gz`]: gzipSync(JSON.stringify({ v: 1, tile: TILE, buildings: { [KEY]: { v: 1, facade: { preset: 'brick-red', tone: 3 } } } })),
};
const fetcher = (url, init) => {
  asked.push(url);
  return url.startsWith('/api/') ? fetch(ORIGIN + url, init) : Promise.resolve(url in deployed ? new Response(deployed[url]) : new Response(null, { status: 404 }));
};
const settings = await loadBuildingSettings({ base: '/x/', fetcher, published: publishedSettings });
const drawn = await settings.tileSettings(TILE);
console.log(JSON.stringify({ facade: drawn[KEY].facade, edited: drawn[KEY].o === 1, asked: asked.filter(url => url.startsWith('/api/')) }));
"""


def check_buildings(request, query, origin, cookie, account, files, owner_env, db_log=None):
    """`account`는 이 요청 쿠키의 운영 계정, `files`는 서버의 LOCATIONQUEST_LOCAL_FILES, `owner_env`는 DB 소유자 연결이 든 환경."""
    def header(headers, name):
        return next((value for key, value in headers.items() if key.lower() == name.lower()), None)

    json_headers = {"Content-Type": "application/json", "Origin": origin, "Cookie": cookie}

    def post(path, body, **extra):
        raw = body if isinstance(body, (str, bytes)) else json.dumps(body)
        status, _, text = request("POST", path, raw, **{**json_headers, **extra})
        return status, (json.loads(text) if text.startswith("{") else text)

    def get(path, **extra):
        status, headers, text = request("GET", path, Cookie=cookie, **extra)
        return status, headers, (json.loads(text) if text.startswith(("{", "[")) else text)

    query(f"INSERT INTO accounts VALUES ('{account}') ON CONFLICT DO NOTHING")
    query(f"DELETE FROM account_roles WHERE account_id = '{account}' AND role = 'place_admin'")
    settings = {"v": 1, "facade": {"tone": 9}}
    save = lambda base, body=None, **kw: post("/api/admin/buildings/settings", {"key": KEY, "baseVersion": base, "settings": body or settings, **kw})

    # 역할이 없으면 모든 운영 주소가 403이고, 로그인이 없으면 401이다. 본문을 읽기 전에 거절한다.
    for method, path in (("GET", "/api/admin/buildings"), ("GET", "/api/admin/buildings/summary"), ("GET", f"/api/admin/buildings/item?key={KEY}"),
                         ("POST", "/api/admin/buildings/settings"), ("POST", "/api/admin/buildings/restore"), ("POST", "/api/admin/buildings/publish"),
                         ("POST", "/api/admin/buildings/rollback"), ("POST", "/api/admin/buildings/reference"),
                         ("GET", f"/api/admin/buildings/photo/{uuid.uuid4()}"), ("GET", f"/api/admin/buildings/compare/{uuid.uuid4()}")):
        status, _, body = request(method, path, "x" * 40000 if method == "POST" else None, **({**json_headers} if method == "POST" else {"Cookie": cookie}))
        assert status == 403 and json.loads(body)["code"] == "PLACE_ADMIN_REQUIRED", (method, path, status, body)
        status, _, _ = request(method, path, "{}" if method == "POST" else None, **({"Origin": origin, "Content-Type": "application/json"} if method == "POST" else {}))
        assert status == 401, (method, path, status)
    query(f"INSERT INTO account_roles VALUES ('{account}', 'place_admin')")

    # 본문 32KB 초과는 413, 다른 출처는 403, 잘못된 설정은 400
    assert post("/api/admin/buildings/settings", "x" * 40000)[0] == 413
    assert post("/api/admin/buildings/settings", json.dumps({"pad": "y" * 40000}))[0] == 413
    assert post("/api/admin/buildings/settings", {"key": KEY}, Origin="http://outside.invalid")[0] == 403
    assert save(0, {"v": 1, "bogus": 1})[0] == 400
    assert save(0, {"v": 1, "facade": {"tone": 99}})[0] == 400
    assert save(0, {"v": 1})[0] == 400 and save(0, {"v": 1})[1] == {"code": "IDENTITY_REQUIRED"}
    assert post("/api/admin/buildings/settings", {"key": "osm/node/1", "baseVersion": 0, "settings": settings})[1] == {"code": "INVALID_KEY"}

    # 저장 201, 같은 판에서 다시 저장하면 409, 되돌리기는 새 판본
    assert save(0, identity={"tile": "-13_-2", "pnu": "1"}) == (201, {"version": 1})
    assert save(0) == (409, {"code": "BUILDING_CHANGED"})
    assert save(1, {"v": 1, "facade": {"tone": 2}}, note="톤 낮춤") == (201, {"version": 2})
    assert post("/api/admin/buildings/restore", {"key": KEY, "version": 1}) == (201, {"version": 3})
    assert post("/api/admin/buildings/restore", {"key": KEY, "version": 77})[1] == {"code": "NOT_FOUND"}
    assert query(f"SELECT origin || ':' || (settings->'facade'->>'tone') FROM building_settings WHERE building_key = '{KEY}' AND version = 3") == "restore:9"

    # 명소의 1단계 자료에 pending이 남으면 저장이 막히고, 안 쓴 이유를 적으면 풀린다
    query(f"""SELECT upsert_building_landmark('{account}', 'jongno-tower', 'seoul', 'jongno', '종로타워', 'building', 'landmark', 37.57, 126.98,
              ARRAY['{KEY_B}'], '{{"tile":"-13_-2"}}'::jsonb, ARRAY['osm'], 'waiting', NULL)""")
    photo = str(uuid.uuid4())
    ref = query(f"""SELECT reference_id FROM add_building_reference('{account}', 'jongno-tower', 1, ARRAY['front'], 'https://example.org/a.jpg', NULL,
                    '정면', NULL, NULL, DATE '2026-12-19', NULL, false, NULL, '{photo}', NULL)""")
    assert post("/api/admin/buildings/settings", {"key": KEY_B, "baseVersion": 0, "settings": settings})[1] == {"code": "UNUSED_REASON_REQUIRED"}
    assert post("/api/admin/buildings/reference", {"referenceId": ref, "unusedReason": "네"})[1] == {"code": "REASON_REQUIRED"}
    assert post("/api/admin/buildings/reference", {"referenceId": ref, "camera": {"yaw": 10, "pitch": 20, "distance": 80, "fov": 40}}) == (200, {"outcome": "changed"})
    assert post("/api/admin/buildings/reference", {"referenceId": ref, "unusedReason": "다른 건물의 사진"}) == (200, {"outcome": "changed"})
    assert post("/api/admin/buildings/settings", {"key": KEY_B, "baseVersion": 0, "settings": settings})[0] == 201

    # 읽기
    status, _, body = get("/api/admin/buildings?q=%EC%A2%85%EB%A1%9C")
    assert status == 200 and [item["id"] for item in body["items"]] == ["jongno-tower"] and body["next"] is None, body
    status, _, body = get(f"/api/admin/buildings/item?key={KEY_B}")
    assert status == 200 and body["landmark"]["id"] == "jongno-tower" and body["references"][0]["state"] == "unused" and len(body["versions"]) == 1, body
    assert get("/api/admin/buildings/item?key=bad")[2] == {"code": "INVALID_KEY"}
    assert get("/api/admin/buildings?state=weird")[2] == {"code": "INVALID_STATE"}
    status, _, body = get("/api/admin/buildings/summary")
    assert status == 200 and {"autoLandmarks", "emptyFaceLandmarks", "unusedReferences", "mismatched", "fallbacks", "belowGwangju", "revision"} <= set(body["counts"]), body
    assert body["counts"]["unusedReferences"] == "1"
    assert body["sources"] == []
    query("SELECT record_building_source_use(gen_random_uuid(), 'jongno', 'register-title', '건물', 583085, 41210, 9011, 3120)")
    status, _, body = get("/api/admin/buildings/summary")
    assert body["sources"] == [{"source": "register-title", "layer": "건물", "rowsRead": "583085", "inZone": "41210", "adopted": "9011", "fallbacks": "3120"}], body["sources"]
    # 명소 좌표, 첫 화면 숫자별 목록, 설정이 있는 건물 찾기
    status, _, body = get("/api/admin/buildings")
    assert body["items"][0]["latitude"] == 37.57 and body["items"][0]["longitude"] == 126.98, body
    assert [item["id"] for item in get("/api/admin/buildings?count=unusedReferences")[2]["items"]] == ["jongno-tower"]
    assert get("/api/admin/buildings?count=autoLandmarks")[2]["items"] == []
    assert get("/api/admin/buildings?count=bogus")[2] == {"code": "INVALID_COUNT"}
    found = get("/api/admin/buildings?q=osm%2Fway%2F4242")[2]["buildings"]
    assert [row["key"] for row in found] == [KEY_B] and found[0]["version"] == 1 and found[0]["tile"] == "-13_-2", found
    assert get(f"/api/admin/buildings/item?key={KEY_B}")[2]["landmark"]["latitude"] == 37.57

    def map_reads(tile="-13_-2"):
        done = subprocess.run(["node", "--input-type=module", "-e", MAP_READS], cwd=ROOT, text=True, capture_output=True, timeout=60,
                              env={**owner_env, "KEY": KEY, "TILE": tile, "ORIGIN": origin})
        assert done.returncode == 0, done.stderr
        return json.loads(done.stdout.splitlines()[-1])

    # 발행한 적이 없으면 지도는 빈 목록을 받고 배포 파일의 값으로 그린다
    status, headers, text = request("GET", "/api/map/buildings/seoul/edits")
    assert status == 200 and json.loads(text) == {"v": 1, "city": "seoul", "revision": 0, "edits": {}}, (status, text)
    assert header(headers, "Cache-Control") == "public, max-age=60", headers
    assert map_reads() == {"facade": {"preset": "brick-red", "tone": 3}, "edited": False, "asked": ["/api/map/buildings/seoul/edits"]}

    # 비공개 그림은 DB가 아는 번호만 읽고, 그림이 없으면 404
    assert get(f"/api/admin/buildings/photo/{photo}")[0] == 404
    target = Path(files) / "buildings/seoul/photo" / photo
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(JPEG)
    status, headers, _ = request("GET", f"/api/admin/buildings/photo/{photo}", raw=True, Cookie=cookie)
    assert status == 200 and header(headers, "Content-Type") == "image/jpeg" and header(headers, "Cache-Control") == "private, no-store", (status, headers)
    assert get(f"/api/admin/buildings/photo/{uuid.uuid4()}")[0] == 404
    assert get("/api/admin/buildings/photo/not-a-uuid")[0] == 400

    # 자동 설정 판이 한 번도 올라오지 않은 조각도 고친 건물은 올릴 수 있고, 올린 값이 지도가 읽는 설정에 나온다
    lone = "gis_buildings/11110000000005"
    assert post("/api/admin/buildings/settings", {"key": lone, "baseVersion": 0, "settings": settings, "identity": {"tile": "4_4"}})[0] == 201
    assert post("/api/admin/buildings/publish", {"keys": [lone]}) == (200, {"revision": 1})
    listed = json.loads(request("GET", "/api/map/buildings/seoul/edits")[2])
    assert listed["revision"] == 1 and list(listed["edits"]) == ["4_4"], listed
    status, headers, raw = request("GET", f"/api/map/buildings/seoul/edits/4_4-{listed['edits']['4_4']}", raw=True, **{"Accept-Encoding": "identity"})
    assert status == 200 and header(headers, "Cache-Control") == "public, max-age=31536000, immutable", (status, headers)
    assert json.loads(raw)["buildings"] == {lone: settings}, raw
    query("DELETE FROM building_releases")

    # 발행: 실행기가 자동 설정과 첫 발행본을 만들고, 운영 화면이 건물키로 다시 발행하고 되돌린다
    done = subprocess.run(["node", "--input-type=module", "-e", AUTO_AND_PUBLISH], cwd=ROOT, text=True, capture_output=True, timeout=60,
                          env={**owner_env, "KEY": KEY, "KEY_B": KEY_B, "ACTOR": account, "LOCATIONQUEST_LOCAL_FILES": str(files)})
    assert done.returncode == 0, done.stderr
    assert json.loads(done.stdout.splitlines()[-1]) == {"revision": 1}
    assert post("/api/admin/buildings/publish", {"keys": [KEY]}) == (200, {"revision": 2})
    assert post("/api/admin/buildings/publish", {"keys": ["gis_buildings/11110000000009"]})[1] == {"code": "NOT_FOUND"}
    assert post("/api/admin/buildings/publish", {"tiles": ["bad"]})[1] == {"code": "INVALID_TILES"}
    assert post("/api/admin/buildings/publish", {})[1] == {"code": "INVALID_TILES"}

    # 방문자 주소: 로그인 없이, DB 조회 0건, 캐시 헤더
    if db_log:
        assert "execute" in db_log.read_text(errors="replace"), "DB 기록에 문장이 남지 않아 0건 확인이 성립하지 않습니다"
    log_start = db_log.stat().st_size if db_log else None
    status, headers, text = request("GET", "/api/map/buildings/seoul/current")
    current = json.loads(text)
    assert status == 200 and current["revision"] == 2 and list(current["tiles"]) == ["-13_-2"], (status, text)
    assert header(headers, "Cache-Control") == "public, max-age=60", headers
    tile_name = f"-13_-2-{current['tiles']['-13_-2']}"
    status, headers, raw = request("GET", f"/api/map/buildings/seoul/tiles/{tile_name}", raw=True, **{"Accept-Encoding": "identity"})
    assert status == 200 and header(headers, "Cache-Control") == "public, max-age=31536000, immutable", (status, headers)
    tile = json.loads(raw)
    assert tile["buildings"][KEY]["o"] == 1 and tile["buildings"][KEY]["facade"]["tone"] == 9 and tile["buildings"][KEY]["facade"]["preset"] == "brick-red", tile
    assert tile["buildings"][KEY_B]["o"] == 1  # 위에서 저장한 덮어쓰기(KEY_B)가 합쳐진다
    seen = map_reads()
    assert seen["facade"] == {"preset": "brick-red", "tone": 9} and seen["edited"], ("올린 값이 지도에 나오지 않습니다", seen)
    assert len(seen["asked"]) == 2 and seen["asked"][0] == "/api/map/buildings/seoul/edits", seen
    for path in ("/api/map/buildings/seoul/edits/x", "/api/map/buildings/seoul/edits/-13_-2-aaaaaaaaaaaa", "/api/map/buildings/busan/edits",
                 "/api/map/buildings/seoul/tiles/..%2Fcurrent", "/api/map/buildings/seoul/tiles/x", "/api/map/buildings/seoul/auto/-13_-2-aaaaaaaaaaaa",
                 "/api/map/buildings/seoul/tiles/-13_-2-aaaaaaaaaaaa", "/api/map/buildings/busan/current", "/api/map/buildings/seoul/models/zzzzzzzzzzzz"):
        assert request("GET", path)[0] == 404, path
    assert request("POST", "/api/map/buildings/seoul/current", "{}", Origin=origin)[0] == 405
    if db_log:
        added = db_log.read_bytes()[log_start:].decode(errors="replace")
        assert "statement:" not in added and "execute " not in added, "발행 주소가 DB를 읽었습니다:\n" + added[:500]

    # 저장소에 자동 설정 파일이 없어진 조각은 크기가 아니라 그 이유로 거절한다
    auto = next((Path(files) / "buildings/seoul/auto").glob("-13_-2-*.json.gz"))
    kept = auto.read_bytes()
    auto.unlink()
    assert post("/api/admin/buildings/publish", {"keys": [KEY]}) == (409, {"code": "AUTO_MISSING"})
    auto.write_bytes(kept)

    # 되돌리기는 새 발행본이고 `current`가 따라간다
    assert post("/api/admin/buildings/rollback", {"revision": 1}) == (200, {"revision": 3})
    assert post("/api/admin/buildings/rollback", {"revision": 99})[1] == {"code": "NOT_FOUND"}
    assert json.loads(request("GET", "/api/map/buildings/seoul/current")[2])["revision"] == 3
    assert query("SELECT string_agg(revision || origin, ',' ORDER BY revision) FROM building_releases") == "1pipeline,2operator,3rollback"

    # 웹 역할은 사용 기록을 쓰지 못한다
    query(f"DELETE FROM account_roles WHERE account_id = '{account}' AND role = 'place_admin'")
    assert get("/api/admin/buildings")[0] == 403
    print("건물 설정 API: 역할·본문 상한·충돌·명소 자료·발행·되돌리기·방문자 주소(DB 조회 0건) 통과.")


def check_building_editor(query, origin, cookie, account):
    """장소 관리자가 두 명소의 첫 설정을 화면에서 저장하고 새로고침한 뒤 저장 행을 대조한다."""
    query(f"INSERT INTO accounts VALUES ('{account}')")
    query(f"INSERT INTO account_roles VALUES ('{account}', 'place_admin')")
    cases = [
        {"key": "ngii/row900001", "name": "수치지도 검사 건물", "tone": 6},
        {"key": KEY_B, "name": "OSM 검사 건물", "tone": 11},
    ]
    for case in cases:
        key, name = case["key"], case["name"]
        source = key.split("/", 1)[0]
        outcome = query(f"""SELECT upsert_building_landmark('{account}', 'editor-{source}', 'seoul', 'jongno', '{name}',
                           'building', 'landmark', 37.57, 126.98, ARRAY['{key}'], '{{"tile":"-13_-2"}}'::jsonb,
                           ARRAY['{source}'], 'waiting', NULL)""")
        assert outcome == "saved", (key, outcome)

    subprocess.run(["node", str(ROOT / "verification/check-building-editor.mjs")], cwd=ROOT, text=True, check=True,
                   input=json.dumps({"origin": origin, "cookie": cookie, "cases": cases}))

    for case in cases:
        key, tone = case["key"], case["tone"]
        saved = query(f"""SELECT version, origin, settings->'facade'->>'tone', actor = '{account}'::uuid
                          FROM building_settings WHERE building_key = '{key}'""")
        assert saved == f"1|operator|{tone}|t", (key, saved)
    print("건물 편집 화면에서 수치지도·OSM 밝기 차 저장, 새로고침, 저장 행 대조를 통과했습니다.")


def standalone(*, editor=False):
    import importlib.util
    spec = importlib.util.spec_from_file_location("check_postgres", ROOT / "verification/check-postgres.py")
    cp = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(cp)
    from check_runtime_roles import WEB_ROLE, provision_runtime_roles
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
    origin = f"http://127.0.0.1:{port}"
    secret = secrets.token_hex(32)
    account = str(uuid.uuid4())
    scratch = Path(tempfile.mkdtemp(prefix="lq-buildings-api-"))
    with cp.disposable_database(trace_sql=True) as pg_socket:
        psql = ["psql", "-XqAt", "-h", str(pg_socket), "-d", "postgres", "-v", "ON_ERROR_STOP=1"]

        def query(sql):
            return subprocess.check_output(psql, input=sql, text=True, timeout=30, env=cp.ENV).strip()

        for migration in sorted((ROOT / "db/migrations").glob("[0-9][0-9][0-9]_*.sql")):
            query(migration.read_text())
        provision_runtime_roles(psql, cp.ENV, quiet=True)
        url = lambda role: f"postgresql://{role}@localhost/postgres?host={pg_socket}&application_name=locationquest-web"
        files = scratch / "objects"
        env = {**os.environ, "DATABASE_URL": url(WEB_ROLE), "LOCATIONQUEST_LOCAL_ORIGIN": origin, "LOCATIONQUEST_LOCAL_SECRET": secret,
               "LOCATIONQUEST_LOCAL_ACCOUNT": account, "LOCATIONQUEST_LOCAL_FILES": str(files), "LOCATIONQUEST_OPERATOR_KEY": secrets.token_urlsafe(32),
               "LOCATIONQUEST_OFFER_KEY": secrets.token_urlsafe(32), "LOCATIONQUEST_HEALTH_SECONDS": "0", "LOCATIONQUEST_CLEANUP": "off",
               "LOCATIONQUEST_FULL_GAME": "on", "NEXT_TELEMETRY_DISABLED": "1"}
        owner_env = {**env, "DATABASE_URL": url(cp.ENV.get("USER", "postgres"))}
        log = Path(pg_socket).resolve() / "pg.log"
        with (scratch / "next.log").open("wb") as out:
            app = subprocess.Popen(["node", str(ROOT / "node_modules/.bin/next"), "start", "--hostname", "127.0.0.1", "--port", str(port)],
                                   cwd=ROOT, stdout=out, stderr=subprocess.STDOUT, env=env)
        try:
            def request(method, path, body=None, raw=False, **headers):
                with closing(HTTPConnection("127.0.0.1", port, timeout=20)) as client:
                    client.request(method, path, body=body, headers=headers)
                    response = client.getresponse()
                    value = response.read()
                    return response.status, dict(response.getheaders()), value if raw else value.decode()

            for _ in range(200):
                assert app.poll() is None, (scratch / "next.log").read_text()[-2000:]
                try:
                    request("GET", "/api/health")
                    break
                except ConnectionRefusedError:
                    time.sleep(0.2)
            status, headers, _ = request("POST", "/api/local-session", Origin=origin, Authorization="Bearer " + secret)
            assert status == 200
            cookie = next(value.split(";", 1)[0] for name, value in headers.items() if name.lower() == "set-cookie")
            if editor:
                check_building_editor(query, origin, cookie, account)
            else:
                check_buildings(request, query, origin, cookie, account, files, owner_env, db_log=log)
        finally:
            app.terminate()
            try:
                app.wait(timeout=8)
            except subprocess.TimeoutExpired:
                app.kill()
                app.wait(timeout=4)
            shutil.rmtree(scratch, ignore_errors=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="일회용 DB와 서버에서 건물 설정을 검사합니다.")
    parser.add_argument("--editor", action="store_true", help="장소 관리자의 브라우저 저장을 검사합니다.")
    standalone(editor=parser.parse_args().editor)
