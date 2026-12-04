"""Exercise the production Next.js build with a disposable DB and loopback-only session."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
import hashlib
from http.client import HTTPConnection
import json
import os
from pathlib import Path
import runpy
import secrets
import socket
import subprocess
import time
from urllib.parse import parse_qs, urlencode, urlparse
from uuid import UUID

from check_place_api import check_places

ROOT = Path(__file__).resolve().parent.parent
PG = runpy.run_path(str(ROOT / "verification/check-postgres.py"))


def fixture_id(name):
    return str(UUID(hex=hashlib.md5(name.encode()).hexdigest()))


def measure_writes(query, db_log):
    tables = (
        "quest_issues", "quest_start_requests", "capture_sessions", "capture_requests",
        "quest_submissions", "evidence_files", "evidence_jobs", "quest_events",
        "quest_reviews", "test_reward_awards", "test_reward_claims",
    )
    query("""
        CREATE FUNCTION trace_workflow_write() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          RAISE LOG 'lq_row_write % %', TG_OP, TG_TABLE_NAME;
          RETURN NULL;
        END;
        $$;
    """ + "".join(
        f"CREATE TRIGGER trace_workflow_write AFTER INSERT OR UPDATE OR DELETE ON {table} "
        "FOR EACH ROW EXECUTE FUNCTION trace_workflow_write();\n" for table in tables
    ))

    def count():
        return sum("[locationquest-web] LOG:" in line and "lq_row_write" in line
                   for line in db_log.read_text().splitlines())
    return count


def check_restore(query, pg_socket):
    pg_args = ["-h", str(pg_socket), "--dbname"]
    env = PG["ENV"]
    tables = (
        "places", "place_versions", "place_entrance_versions", "place_observations", "place_submissions",
        "quest_issues", "quest_submissions", "evidence_files", "evidence_jobs", "quest_reviews",
        "test_reward_awards", "test_reward_claims",
    )
    counts = "SELECT " + ", ".join(
        f"(SELECT md5(coalesce(string_agg(t::text, '|' ORDER BY t::text), '')) FROM {table} t)" for table in tables
    )
    before = query(counts)
    dump = subprocess.check_output(["pg_dump", "-Fc", *pg_args, "postgres"], env=env, timeout=20)
    subprocess.run(["createdb", "-h", str(pg_socket), "restored"], env=env, check=True, timeout=10)
    subprocess.run(["pg_restore", *pg_args, "restored", "--exit-on-error"],
                   input=dump, env=env, check=True, timeout=20)
    restored = subprocess.check_output(["psql", "-XqAt", *pg_args, "restored", "-v", "ON_ERROR_STOP=1"],
                                       input=counts, text=True, env=env, timeout=10).strip()
    assert before == restored
    print(f"로컬 pg_dump·pg_restore 뒤 핵심 테이블 {len(tables)}개의 행 해시가 일치했습니다.")


def check_exhausted_review(request, query, origin, cookie):
    _, submission, job = PG["create_inspection_fixture"](query, "web-exhausted")
    query("INSERT INTO account_roles VALUES (md5('player')::uuid, 'quest_reviewer') ON CONFLICT DO NOTHING")
    page = "/admin/submissions/" + submission
    status, _, pending = request("GET", page, Cookie=cookie)
    assert status == 200 and "파일 검사 중" in pending

    PG["exhaust_inspection"](query, job, "io")
    status, _, available = request("GET", page, Cookie=cookie)
    assert status == 200 and "재시도 한도까지 사진 검사를 완료하지 못했습니다." in available
    assert "파일 검사 중" not in available and '<option value="needs_resubmission"' in available
    assert '<option value="approved"' not in available

    def review(decision):
        body = json.dumps({"stateVersion": 2, "decision": decision, "reason": "검사 재시도 소진"})
        return request("POST", "/api" + page + "/review", body=body, Cookie=cookie, Origin=origin,
                       **{"Content-Type": "application/json", "Idempotency-Key": "exhausted-" + decision})

    status, _, denied = review("approved")
    assert status == 409 and json.loads(denied)["code"] == "INSPECTION_REQUIRED"
    assert review("needs_resubmission")[0] == 201
    print("검사 소진 표시·승인 차단·재촬영 요청을 합성 데이터로 확인했습니다.")


def check_photo_reuse(request, query, cookie):
    notice = "이 프로그램의 이전 제출에 같은 사진 파일이 있습니다."

    def inspected_photo(account, *, inspection="ready", **fixture):
        _, submission, job = PG["create_inspection_fixture"](query, account, **fixture)
        leased, token = query("SELECT job_id, lease_token FROM take_evidence_job()").split("|")
        assert leased == job
        preview = "'fixture-preview'" if inspection == "ready" else "NULL"
        assert query(f"SELECT finish_evidence_job('{job}', '{token}', '{inspection}', {preview})") == "t"
        return "/admin/submissions/" + submission

    earlier = inspected_photo("web-photo-first")
    duplicate = inspected_photo("web-photo-duplicate", run="other")
    different = inspected_photo("web-photo-different", photo="different fixture photo")
    other_program = inspected_photo("web-photo-other-program", program="season two", run="later season")
    inspected_photo("web-photo-bad-prior", photo="unverified photo", inspection="bad_file")
    unverified_prior = inspected_photo("web-photo-after-bad", photo="unverified photo")
    for page, expected in ((duplicate, True), (earlier, False), (different, False),
                           (other_program, False), (unverified_prior, False)):
        status, _, html = request("GET", page, Cookie=cookie)
        assert status == 200
        assert (notice in html) == expected, f"Photo reuse notice expected={expected} for {page}"
        assert '<option value="approved"' in html
    assert request("GET", duplicate)[0] == 404
    print("운영 심사에서 같은 프로그램의 이전 검사 완료 파일과 일치할 때 중복 표시를 확인했습니다.")


def check_personal_guide(request, query, writes, origin, cookie, issue, other_issue, guide_log):
    page = "/quests/" + issue
    endpoint = "/api" + page + "/hint"
    action = "공원 입구 표지판 전체를 찍으세요."
    status, _, html = request("GET", page, Cookie=cookie)
    assert status == 200 and "내 AI 안내" in html and action in html
    assert "OpenRouter로 안내 받기" in html and 'type="password"' not in html and '문구 복사' not in html
    assert "sk-or-v1-" not in html

    def start():
        status, headers, _ = request("POST", endpoint, Cookie=cookie, Origin=origin)
        headers = {key.lower(): value for key, value in headers.items()}
        assert status == 303 and headers["cache-control"] == "private, no-store"
        callback = urlparse(headers["location"])
        assert (callback.scheme, callback.netloc, callback.path) == ("https", "openrouter.ai", "/auth")
        params = parse_qs(callback.query)
        assert params["callback_url"] == [origin + endpoint] and params["code_challenge_method"] == ["S256"]
        assert params["expiration"] == ["1-hour"] and params["limit"] == ["0.10"]
        assert len(params["state"][0]) == len(params["code_challenge"][0]) == 43
        assert "HttpOnly" in headers["set-cookie"] and "SameSite=lax" in headers["set-cookie"]
        assert "sk-or-v1-" not in headers["location"] + headers["set-cookie"]
        return params["state"][0], params["code_challenge"][0], headers["set-cookie"].split(";", 1)[0]

    def landing(kind, state, challenge, attempt_cookie):
        url = endpoint + "?" + urlencode({"code": "fixture-" + kind + "." + challenge, "state": state})
        status, _, html = request("GET", url, Cookie=attempt_cookie)
        assert status == 200 and page + "?ai=1" in html
        assert "fixture-" not in html and "sk-or-v1-" not in html

    def result(attempt_cookie, session=cookie):
        status, headers, body = request("GET", endpoint + "?result=1", Cookie=session + "; " + attempt_cookie)
        assert any(name.lower() == "cache-control" and value == "private, no-store"
                   for name, value in headers.items())
        assert "sk-or-v1-" not in body
        return status, json.loads(body)

    before = writes()
    snapshot = query(f"SELECT row_to_json(q) FROM quest_issues q WHERE issue_id = '{issue}'")
    assert request("POST", endpoint, Cookie=cookie, Origin="http://outside.invalid")[0] == 403
    assert request("POST", endpoint, Origin=origin)[0] == 401
    assert request("POST", "/api/quests/" + other_issue + "/hint", Origin=origin, Cookie=cookie)[0] == 404
    assert result("lq_ai_request=none") == (404, {"code": "GUIDE_NOT_CONNECTED"})
    state, challenge, attempt_cookie = start()
    landing("valid", state, challenge, "lq_ai_request=wrong")
    landing("valid", "other-state", challenge, attempt_cookie)
    assert not guide_log.exists()

    for suffix, status, code in (
        ("unlimited", 422, "GUIDE_KEY_LIMIT"),
        ("long", 422, "GUIDE_KEY_LIMIT"),
        ("spent", 402, "GUIDE_CREDIT"),
        ("admin", 422, "GUIDE_KEY_INVALID"),
        ("invalid", 422, "GUIDE_KEY_INVALID"),
        ("busy", 429, "GUIDE_BUSY"),
        ("empty", 503, "GUIDE_UNAVAILABLE"),
    ):
        state, challenge, attempt_cookie = start()
        landing(suffix, state, challenge, attempt_cookie)
        assert result(attempt_cookie) == (status, {"code": code})
    assert guide_log.read_text().splitlines() == ["exchange", "key"] * 5 + ["exchange", "key", "chat"] * 2
    state, challenge, attempt_cookie = start()
    landing("valid", state, challenge, attempt_cookie)
    landing("valid", state, challenge, attempt_cookie)
    assert result(attempt_cookie, session="") == (401, {"code": "AUTH_REQUIRED"})
    assert result(attempt_cookie) == (200, {"explanation": "공원 입구에서 표지판 전체가 나오도록 찍으세요."})
    assert result(attempt_cookie) == (404, {"code": "GUIDE_NOT_CONNECTED"})
    assert guide_log.read_text().splitlines() == ["exchange", "key"] * 5 + ["exchange", "key", "chat"] * 3
    assert writes() == before
    assert query(f"SELECT row_to_json(q) FROM quest_issues q WHERE issue_id = '{issue}'") == snapshot
    print("참가자 AI의 PKCE·상태·재사용·소유권·키 한도와 DB 쓰기 0건을 확인했습니다.")



def check_generated_course(request, query, origin, cookie, path, guarded_node, app_env):
    program = fixture_id("generated program")
    run = fixture_id("generated course")
    item = fixture_id("price test item")
    observation = fixture_id("price test observation")
    query("""
        INSERT INTO programs VALUES (md5('generated program')::uuid);
        INSERT INTO program_participations (program_id, account_id)
        VALUES (md5('generated program')::uuid, md5('player')::uuid);
        INSERT INTO place_sources (source_id, provider, reuse_scope)
        VALUES (md5('price source')::uuid, 'fixture', 'fixture');
        INSERT INTO place_items (item_id, place_id, name)
        VALUES (md5('price test item')::uuid, md5('market')::uuid, '사과');
        INSERT INTO place_observations (
          observation_id, place_id, place_version_id, item_id, source_id, value_krw, unit, observed_at, valid_until
        ) VALUES (
          md5('price test observation')::uuid, md5('market')::uuid, md5('market v1')::uuid,
          md5('price test item')::uuid, md5('price source')::uuid, 1000, '개',
          clock_timestamp() - interval '1 day', clock_timestamp() + interval '1 day'
        );
    """)
    manifest = {
        "programId": program, "runId": run, "version": 1, "areaCode": "test",
        "missions": [
            {"kind": "entrance-sign", "placeId": fixture_id("park"), "placeVersionId": fixture_id("park v1"),
             "entranceId": fixture_id("enter park"), "targetId": fixture_id("gate sign"), "durationSeconds": 420},
            {"kind": "product-price", "placeId": fixture_id("market"), "placeVersionId": fixture_id("market v1"),
             "entranceId": fixture_id("enter market"), "itemId": item, "observationId": observation,
             "durationSeconds": 600},
        ],
    }

    def write(value):
        path.write_text(json.dumps(value), encoding="utf-8")

    def generate(*args, succeed=True):
        result = subprocess.run([*guarded_node, "scripts/publish-quest-course.mjs", str(path), *args],
                                cwd=ROOT, env=app_env, capture_output=True, text=True, timeout=12)
        if succeed:
            assert result.returncode == 0, result.stderr
            return json.loads(result.stdout)
        assert result.returncode == 1
        return result.stderr

    write(manifest)
    preview = generate()
    assert preview["outcome"] == "preview"
    assert [row["kind"] for row in preview["missions"]] == ["entrance-sign", "product-price"]
    assert query(f"SELECT count(*) FROM course_runs WHERE run_id = '{run}'") == "0"
    assert "다시 검수" in generate("--publish", "0" * 64, succeed=False)
    approved = preview["previewDigest"]
    assert generate("--publish", approved)["outcome"] == "published"
    assert generate("--publish", approved)["outcome"] == "existing"
    assert query(f"SELECT count(*) FROM course_slots WHERE run_id = '{run}'") == "2"

    write({**manifest, "areaCode": "different"})
    assert "지역" in generate(succeed=False)
    write({**manifest, "missions": [manifest["missions"][0]] * 2})
    assert "중복" in generate(succeed=False)
    write({**manifest, "runId": fixture_id("duplicate edition")})
    assert "덮어쓸 수 없습니다" in generate("--publish", generate()["previewDigest"], succeed=False)
    write(manifest)

    endpoint = "/api" + preview["runPath"] + "/quests"
    status, _, body = request("GET", endpoint, Cookie=cookie)
    offer = json.loads(body)["offer"]
    assert status == 200 and offer["action"] == preview["missions"][0]["action"] and offer["durationSeconds"] == 420
    status, _, body = request("POST", endpoint, body=json.dumps({"offerToken": offer["offerToken"]}),
                              Origin=origin, Cookie=cookie,
                              **{"Content-Type": "application/json", "Idempotency-Key": "generated-course-accept"})
    quest = json.loads(body)["quest"]
    assert status == 201 and quest["action"] == offer["action"]
    assert query(f"SELECT state FROM quest_issues WHERE issue_id = '{quest['issueId']}'") == "issued"
    query(f"UPDATE quest_issues SET state = 'expired' WHERE issue_id = '{quest['issueId']}'")
    price_offer = json.loads(request("GET", endpoint, Cookie=cookie)[2])["offer"]
    assert price_offer["action"] == preview["missions"][1]["action"] and price_offer["durationSeconds"] == 600
    query(f"UPDATE place_observations SET valid_until = clock_timestamp() WHERE observation_id = '{observation}'")
    assert json.loads(request("GET", endpoint, Cookie=cookie)[2])["outcome"] == "no_candidate"
    assert "유효한 가격 관측" in generate(succeed=False)
    print("지역·입구·상품 검수, 코스 미리보기·중복 공개 차단, Next.js 제안·수락과 가격 만료를 확인했습니다.")

def verify(port):
    origin = f"http://127.0.0.1:{port}"
    secret = secrets.token_hex(32)
    with PG["disposable_database"](trace_sql=True) as pg_socket:
        db_log = Path(pg_socket).resolve() / "pg.log"
        egress_log = Path(pg_socket).resolve() / "egress.log"
        guide_log = Path(pg_socket).resolve() / "guide.log"
        guarded_node = ["node", "--require", str(ROOT / "verification/loopback-only.cjs")]
        psql = ["psql", "-XqAt", "-h", str(pg_socket), "-d", "postgres", "-v", "ON_ERROR_STOP=1"]

        def query(sql):
            return subprocess.check_output(psql, input=sql, text=True, timeout=15, env=PG["ENV"]).strip()

        for migration in sorted((ROOT / "db/migrations").glob("[0-9][0-9][0-9]_*.sql")):
            query(migration.read_text())
        query((ROOT / "verification/fixtures/quest-courses.sql").read_text())
        writes = measure_writes(query, db_log)

        app_env = {
                **os.environ,
                "DATABASE_URL": "postgresql://" + PG["ENV"].get("USER", "postgres") + "@localhost/postgres?host=" + str(pg_socket) + "&application_name=locationquest-web",
                "LOCATIONQUEST_LOCAL_ORIGIN": origin,
                "LOCATIONQUEST_LOCAL_SECRET": secret,
                "LOCATIONQUEST_LOCAL_ACCOUNT": fixture_id("player"),
                "LOCATIONQUEST_LOCAL_FILES": str(Path(pg_socket).resolve() / "objects"),
                "NEXT_TELEMETRY_DISABLED": "1",
                "LOCATIONQUEST_OPENROUTER_GUIDE": "1",
                "LOCATIONQUEST_OPENROUTER_MODEL": "fixture/model",
                "OPENROUTER_API_KEY": "sk-or-v1-test-company-never-use",
                "LOCATIONQUEST_TEST_GUIDE_LOG": str(guide_log),
                "LOCATIONQUEST_TEST_DB_SOCKET": str(pg_socket / ".s.PGSQL.5432"),
                "LOCATIONQUEST_TEST_EGRESS_LOG": str(egress_log),
        }
        app = subprocess.Popen(
            [*guarded_node, "--require", str(ROOT / "verification/openrouter-fixture.cjs"),
             str(ROOT / "node_modules/.bin/next"), "start", "--hostname", "127.0.0.1", "--port", str(port)],
            cwd=ROOT, stdout=subprocess.DEVNULL, env=app_env,
        )

        def request(method, path, body=None, raw=False, **headers):
            with closing(HTTPConnection("127.0.0.1", port, timeout=5)) as client:
                client.request(method, path, body=body, headers=headers)
                response = client.getresponse()
                value = response.read()
                return response.status, dict(response.getheaders()), value if raw else value.decode()

        try:
            for _ in range(50):
                assert app.poll() is None, "Next.js stopped"
                try:
                    assert request("GET", "/")[0] == 200
                    break
                except ConnectionRefusedError:
                    time.sleep(0.1)
            else:
                raise AssertionError("Next.js did not listen on loopback")

            map_path = "/game-map/index.html"
            status, _, html = request("GET", "/")
            assert status == 200 and map_path in html
            status, _, html = request("GET", map_path)
            assert status == 200 and "/game-map/assets/" in html
            base = "/game-map/data/gyeongan/"
            status, _, body = request("GET", base + "manifest.json")
            assert status == 200
            for layer in json.loads(body)["layers"].values():
                status, _, blob = request("GET", base + layer["file"], raw=True)
                assert status == 200 and len(blob) == layer["bytes"]
                assert hashlib.sha256(blob).hexdigest() == layer["sha256"]

            path = "/api/runs/" + fixture_id("morning") + "/quests"
            anonymous = request("POST", path, Origin=origin)
            assert anonymous[0] == 401, (anonymous[0], anonymous[2])
            status, headers, _ = request("POST", "/api/local-session", Origin=origin, Authorization="Bearer " + secret)
            assert status == 200
            cookie = next(value.split(";", 1)[0] for name, value in headers.items() if name.lower() == "set-cookie")

            assert request("GET", path)[0] == 401
            before_writes = writes()
            status, _, proposed = request("GET", path, Cookie=cookie)
            assert status == 200
            proposal = json.loads(proposed)
            assert proposal["outcome"] == "offer" and proposal["offer"]["durationSeconds"] == 300
            assert proposal["offer"]["action"] == "공원 입구 표지판 전체를 찍으세요."
            token = proposal["offer"]["offerToken"]
            status, _, html = request("GET", "/runs/" + fixture_id("morning"), Cookie=cookie)
            assert status == 200 and "이 미션 수락" in html and "<time " not in html
            assert request("GET", path, Cookie=cookie)[0] == 200
            assert writes() - before_writes == 0
            assert query("SELECT count(*) FROM quest_issues") == "0"

            def start(key, run="morning", offered=token):
                return request("POST", "/api/runs/" + fixture_id(run) + "/quests",
                               json.dumps({"offerToken": offered}), Origin=origin, Cookie=cookie,
                               **{"Idempotency-Key": key, "Content-Type": "application/json"})

            assert request("POST", path, Origin="http://outside.invalid", Cookie=cookie)[0] == 403
            status, _, body = request("POST", path, Origin=origin, Cookie=cookie, **{"Idempotency-Key": "no-offer"})
            assert status == 400 and json.loads(body)["code"] == "OFFER_REQUIRED"
            changed = ("0" if token[0] != "0" else "1") + token[1:]
            status, _, body = start("tampered", offered=changed)
            assert status == 409 and json.loads(body)["code"] == "OFFER_CHANGED"
            query("UPDATE places SET status = 'paused' WHERE place_id = md5('park')::uuid")
            status, _, body = start("stale")
            assert status == 409 and json.loads(body)["code"] == "OFFER_CHANGED"
            replacement = json.loads(request("GET", path, Cookie=cookie)[2])
            assert replacement["offer"]["place"] == "market"
            assert writes() - before_writes == 0
            assert query("SELECT count(*) FROM quest_issues") == "0"
            query("UPDATE places SET status = 'active' WHERE place_id = md5('park')::uuid")
            before_writes = writes()
            with ThreadPoolExecutor(2) as pool:
                first, other = pool.map(start, ["start-a", "start-b"])
            assert sorted([first[0], other[0]]) == [200, 201], (first[2], other[2])
            first_quest = json.loads(first[2])["quest"]
            assert json.loads(other[2])["quest"]["issueId"] == first_quest["issueId"]
            assert first_quest["action"] == proposal["offer"]["action"]
            assert writes() - before_writes == 3  # issue and one request row per distinct key
            before_writes = writes()
            assert start("start-a")[0] == 200
            assert start("start-a", "repeat")[0] == 409
            assert writes() - before_writes == 0
            assert query("SELECT count(*) FROM quest_issues") == "1"

            issue = first_quest["issueId"]
            assert request("GET", "/api/quests/" + issue)[0] == 401
            status, headers, response = request("GET", "/api/quests/" + issue, Cookie=cookie)
            assert status == 200
            assert any(key.lower() == "cache-control" and value == "private, no-store" for key, value in headers.items())
            assert json.loads(response)["deadlineAt"] == first_quest["deadlineAt"]
            status, _, html = request("GET", "/quests/" + issue, Cookie=cookie)
            assert status == 200 and "남은 시간" in html and "공원 입구 표지판 전체" in html
            # Roll back the ownership fixture immediately after the provider checks.
            query("INSERT INTO accounts (account_id) VALUES (md5('guide-other')::uuid)")
            query("UPDATE program_participations SET account_id = md5('guide-other')::uuid "
                  "WHERE account_id = md5('player')::uuid")
            denied = request("POST", "/api/quests/" + issue + "/hint", Origin=origin, Cookie=cookie)
            assert denied[0] == 404 and not guide_log.exists()
            query("UPDATE program_participations SET account_id = md5('player')::uuid "
                  "WHERE account_id = md5('guide-other')::uuid")
            check_personal_guide(request, query, writes, origin, cookie, issue, fixture_id("missing"), guide_log)
            if os.environ.get("LOCATIONQUEST_TEST_BROWSER") == "1":
                def browser_phase(phase, browser_issue):
                    subprocess.run(["node", "verification/check-browser.mjs"], cwd=ROOT, env={
                        **os.environ, "LOCATIONQUEST_TEST_ORIGIN": origin, "LOCATIONQUEST_TEST_SECRET": secret,
                        "LOCATIONQUEST_TEST_RUN": fixture_id("morning"), "LOCATIONQUEST_TEST_DB_LOG": str(db_log),
                        "LOCATIONQUEST_TEST_PHASE": phase, "LOCATIONQUEST_TEST_ISSUE": browser_issue,
                    }, check=True, timeout=45)

                before_writes = writes()
                browser_phase("camera", issue)
                assert writes() - before_writes == 8  # session and key, then six receipt writes
                assert query("SELECT count(*) FROM quest_start_requests") == "2"
                assert query("SELECT count(*) FROM quest_issues") == "1"
                assert query("SELECT count(*) FROM quest_submissions") == "1"
                assert query("SELECT count(*) FROM evidence_files WHERE media_type = 'image/jpeg' AND byte_count > 0") == "1"
                assert query("SELECT count(*) FROM evidence_jobs WHERE state = 'queued'") == "1"
                files = list((Path(pg_socket).resolve() / "objects").iterdir())
                assert len(files) == 1 and files[0].read_bytes().startswith(b'\xff\xd8\xff')
                metadata = subprocess.check_output([*guarded_node, "--input-type=module", "-e", """
                    import sharp from 'sharp';
                    const { format, exif } = await sharp(process.argv[1]).metadata();
                    console.log(JSON.stringify({ format, hasExif: Boolean(exif) }));
                """, str(files[0])], cwd=ROOT, env=app_env, text=True, timeout=10)
                assert json.loads(metadata) == {"format": "jpeg", "hasExif": False}
                print("EXIF 없는 브라우저 직접 촬영 JPEG를 제품 API가 접수했습니다.")
                assert "[locationquest-web]" in db_log.read_text()
                counts = """
                    SELECT (SELECT count(*) FROM quest_submissions), (SELECT count(*) FROM evidence_files),
                           (SELECT count(*) FROM evidence_jobs), (SELECT count(*) FROM quest_events)
                """
                assert query(counts) == "1|1|1|1"
                accepted = json.loads(query("""
                    SELECT json_build_object(
                      'issue', issue_id, 'session', capture_session_id, 'key', request_key, 'id', submission_id,
                    'time', to_char(accepted_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
                    ) FROM quest_submissions
                """))
                original = files[0].with_suffix(".saved")
                files[0].rename(original)
                try:
                    files[0].write_bytes(b"storage unreadable as a photo")
                    before_writes = writes()
                    status, _, body = request("POST", f'/api/quests/{accepted["issue"]}/submissions',
                                              json.dumps({"sessionId": accepted["session"]}), Origin=origin,
                                              Cookie=cookie, **{"Idempotency-Key": accepted["key"],
                                                                "Content-Type": "application/json"})
                    assert status == 200, body
                    assert json.loads(body) == {"receiptId": accepted["id"], "acceptedAt": accepted["time"]}
                    assert writes() == before_writes
                    assert query(counts) == "1|1|1|1"
                    assert query("SELECT state_version FROM quest_issues") == "2"
                    print("저장소의 사진을 읽을 수 없을 때 같은 사진 영수증을 돌려줬습니다. 재전송 추가 기록 0건.")
                finally:
                    original.replace(files[0])
                worker = subprocess.check_output([*guarded_node, "scripts/process-evidence-jobs.mjs"], cwd=ROOT, env=app_env,
                                                 text=True, timeout=20)
                assert json.loads(worker) == {"ready": 1, "bad_file": 0, "retry": 0, "stale": 0}
                assert query("SELECT count(*) FROM evidence_files WHERE inspection_state = 'ready' AND preview_version IS NOT NULL") == "1"
                previews = list((Path(pg_socket).resolve() / "objects/previews").iterdir())
                assert len(previews) == 1 and previews[0].read_bytes().startswith(b'\xff\xd8\xff')
                print("작업 실행기가 실제 JPEG 한 건을 검증하고 비공개 미리보기를 생성했습니다.")
                file_id = query("SELECT file_id FROM evidence_files")
                submission = query("SELECT submission_id FROM quest_submissions")
                preview = "/api/evidence/" + file_id + "/preview"
                assert request("GET", preview)[0] == 401
                status, _, image = request("GET", preview, raw=True, Cookie=cookie)
                assert status == 200 and image == previews[0].read_bytes()
                page = "/admin/submissions/" + submission
                endpoint = "/api" + page
                review_body = json.dumps({"stateVersion": 2, "decision": "approved", "reason": "시험 사진 조건 확인"})
                review_headers = {"Idempotency-Key": "review-once", "Content-Type": "application/json"}
                assert request("GET", page, Cookie=cookie)[0] == 404
                assert request("POST", endpoint + "/review", body=review_body, Origin=origin, Cookie=cookie, **review_headers)[0] == 403
                query("INSERT INTO account_roles VALUES (md5('player')::uuid, 'quest_reviewer')")
                assert request("GET", page, Cookie=cookie)[0] == 200
                before_writes = writes()
                saved = request("POST", endpoint + "/review", body=review_body, Origin=origin, Cookie=cookie, **review_headers)
                assert writes() - before_writes == 5
                before_writes = writes()
                replayed = request("POST", endpoint + "/review", body=review_body, Origin=origin, Cookie=cookie, **review_headers)
                assert writes() == before_writes
                assert saved[0] == 201 and replayed[0] == 200 and saved[2] == replayed[2]
                decision = json.loads(request("GET", "/api/quests/" + issue, Cookie=cookie)[2])
                assert decision["state"] == "approved" and decision["reviewReason"] == "시험 사진 조건 확인"
                assert decision["latestReceiptAt"] == accepted["time"]
                html = request("GET", "/quests/" + issue, Cookie=cookie)[2]
                assert "기한 내 사진 접수" in html and "미션 성공" in html
                assert "시험 보상 받기" in html and "다음 미션 확인" in html
                award = query("SELECT award_id FROM test_reward_awards")
                before_writes = writes()
                with ThreadPoolExecutor(2) as pool:
                    claims = list(pool.map(lambda _: request("POST", "/api/rewards/" + award + "/claim",
                                                             Origin=origin, Cookie=cookie), range(2)))
                assert sorted(claim[0] for claim in claims) == [200, 201]
                assert claims[0][2] == claims[1][2]
                assert writes() - before_writes == 1
                assert query("SELECT count(*) FROM test_reward_claims") == "1"
                html = request("GET", "/quests/" + issue, Cookie=cookie)[2]
                assert "시험 포인트" in html and "수령 시각" in html and "다음 미션 확인" in html
                browser_phase("next", issue)
                following = query("SELECT issue_id FROM quest_issues WHERE state = 'issued'")
                query(f"""
                    UPDATE quest_issues SET started_at = clock_timestamp(),
                      deadline_at = clock_timestamp() + INTERVAL '4 seconds'
                    WHERE issue_id = '{following}'
                """)
                browser_phase("expiry", following)
                assert query(f"SELECT state FROM quest_issues WHERE issue_id = '{following}'") == "expired"
                assert query(f"SELECT count(*) FROM quest_submissions WHERE issue_id = '{following}'") == "0"
                status, _, exhausted = request("GET", path, Cookie=cookie)
                assert status == 200 and json.loads(exhausted)["outcome"] == "no_candidate"
                print("쓰기 행 수. 수락 동시 2건 3행, 촬영 세션 2행, 사진 접수 6행, 승인 5행, 동시 수령 1행.")
            check_exhausted_review(request, query, origin, cookie)
            check_photo_reuse(request, query, cookie)
            query("SET client_min_messages = warning; DROP FUNCTION trace_workflow_write() CASCADE;")
            check_generated_course(request, query, origin, cookie, Path(pg_socket).resolve() / "reviewed-course.json",
                                   guarded_node, app_env)
            check_places(request, query, origin, cookie, fixture_id, issue)
            check_restore(query, pg_socket)
            assert not egress_log.exists(), "An external connection was attempted"
            print("Next.js·사진 작업 실행기의 외부 연결 시도 0건.")
            print("Next.js 발급·재전송·동시 시작·키 충돌·인증과 Origin·퀘스트 GET·서버 렌더 통과.")
        finally:
            app.terminate()
            try:
                app.wait(timeout=8)
            except subprocess.TimeoutExpired:
                app.kill()
                app.wait(timeout=4)


if __name__ == "__main__":
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
    verify(port)
