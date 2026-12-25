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
import shutil
import socket
import subprocess
import sys
import time
from uuid import UUID

from check_access import check_access
from check_anonymous_accounts import check_anonymous_accounts
from check_area_course import check_area_course
from check_changed_records import check_changed_records
from check_backup import check_backup
from check_evidence_review import check_evidence_review
from check_failures import check_failures
from check_evidence_snapshot import check_evidence_snapshot
from check_operator_headers import check_operator_headers
from check_own_data import check_own_data
from check_phone import check_phone
from check_photo_holds import check_photo_holds
from check_place_api import check_places
from check_program_admin import check_program_admin
from check_course_edition import check_course_edition
from check_journey import check_journey
from check_ranking import check_ranking
from check_quest_cms import check_quest_cms
from check_second_chance import check_second_chance
from check_untimed_course import check_untimed_course
from check_security_probe import check_security_probe
from check_runtime_roles import apply_runtime_grants, provision_runtime_roles, WEB_ROLE, WORKER_ROLE
from check_hosted_offer import check_hosted_offer
from check_location_approval import check_location_approval
from check_map_bundle import check_map_bundle
from check_mcp_lab import check_mcp_lab
from check_service_health import check_service_health
from check_team_release import check_team_release
from check_migration_tool import check_migration_tool
from check_team_artifacts import check_team_artifacts
from check_visitor_reads import check_visitor_reads
from check_web_oidc import check_web_oidc, disposable_web_issuer
from check_worker_recovery import check_worker_recovery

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
    start = time.perf_counter()
    pg_args = ["-h", str(pg_socket), "--dbname"]
    env = PG["ENV"]
    tables = (
        "accounts", "account_credentials", "participant_web_identities", "account_roles", "operator_role_audit", "programs", "program_participations",
        "quest_course_drafts", "course_runs", "course_availability_audit",
        "places", "place_availability_audit", "place_versions", "place_entrance_versions", "place_observations", "place_submissions",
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
    restored_psql = ["psql", "-XqAt", *pg_args, "restored", "-v", "ON_ERROR_STOP=1"]
    apply_runtime_grants(restored_psql, env)
    restored = subprocess.check_output(restored_psql,
                                       input=counts, text=True, env=env, timeout=10).strip()
    assert before == restored
    for role, sql in (
        (WEB_ROLE, "DELETE FROM operator_role_audit"),
        (WORKER_ROLE, "SELECT account_id FROM accounts"),
    ):
        denied = subprocess.run([*restored_psql, "-U", role], input=sql, env=env, text=True, capture_output=True, timeout=10)
        assert denied.returncode != 0 and "permission denied" in denied.stderr, denied.stderr
    elapsed = round((time.perf_counter() - start) * 1000)
    print(f"로컬 DB 백업·복원·대조 {elapsed}ms. 핵심 테이블 {len(tables)}개의 행 해시와 실행 역할의 접근 거절을 확인했습니다.")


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
    assert request("GET", duplicate)[0] == 307  # Without the operator sign-in: to /admin/login
    print("운영 심사에서 같은 프로그램의 이전 검사 완료 파일과 일치할 때 중복 표시를 확인했습니다.")


def check_generated_course(request, query, writes, origin, cookie, path, guarded_node, app_env):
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

    def inventory(*args):
        before = writes()
        result = subprocess.run([*guarded_node, "scripts/inspect-quest-inventory.mjs", *args],
                                cwd=ROOT, env=app_env, capture_output=True, text=True, timeout=12)
        assert result.returncode == 0, result.stderr
        assert writes() == before
        return json.loads(result.stdout)

    regional = inventory("gyeongan")
    scene_counts = json.loads((ROOT / "game-map/public/data/gyeongan/manifest.json").read_text())["counts"]
    assert regional["terrain"]["total"] == sum(scene_counts.values())
    assert regional["publishedPlaces"] == regional["validMissionsNow"] == 0
    unpublished = inventory("test", run)
    assert not unpublished["runExists"] and unpublished["terrain"] is None
    assert unpublished["registeredSlots"] == 0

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
    fresh = inventory("test", run, fixture_id("player"))
    assert fresh["runExists"] and fresh["publishedPlaces"] == fresh["verifiedEntrances"] == 2
    assert fresh["actionFamilies"] == fresh["distinctMissions"] == fresh["validMissionsNow"] == 2
    assert fresh["participant"] == {"status": "ready", "remaining": 2} and fresh["excludedSlots"] == {}
    assert inventory("test", run, fixture_id("outsider"))["participant"] == {"status": "not_enrolled", "remaining": 0}

    write({**manifest, "areaCode": "different"})
    assert "지역" in generate(succeed=False)
    write({**manifest, "missions": [manifest["missions"][0]] * 2})
    assert "중복" in generate(succeed=False)
    write({**manifest, "runId": fixture_id("duplicate edition")})
    assert "덮어쓸 수 없습니다" in generate("--publish", generate()["previewDigest"], succeed=False)
    write(manifest)

    query(f"""
        INSERT INTO quest_copy_variants
          VALUES (md5('inventory reworded copy')::uuid, '1', 'ko', 'neutral',
                  sha256('inventory reworded copy'::bytea), 0, '공원 표지판의 전체 모습을 사진으로 남기세요.');
        INSERT INTO quest_definitions
        SELECT md5('inventory reworded definition')::uuid, definition.quest_identity_id, definition.place_id,
               definition.place_version_id, definition.entrance_id, NULL, NULL,
               md5('inventory reworded copy')::uuid, definition.evidence_policy_version, definition.duration_seconds
        FROM course_slots slot JOIN quest_definitions definition USING (definition_id)
        WHERE slot.run_id = '{run}' AND slot.position = 1;
        INSERT INTO course_slots VALUES ('{run}', 3, md5('inventory reworded definition')::uuid);
    """)
    variants = inventory("test", run, fixture_id("player"))
    assert variants["registeredSlots"] == 3 and variants["distinctMissions"] == variants["validMissionsNow"] == 2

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
    active = inventory("test", run, fixture_id("player"))
    assert active["participant"] == {"status": "active_quest", "remaining": 1}
    assert active["excludedSlots"] == {"already_issued": 2}
    query(f"UPDATE quest_issues SET state = 'expired' WHERE issue_id = '{quest['issueId']}'")
    price_offer = json.loads(request("GET", endpoint, Cookie=cookie)[2])["offer"]
    assert price_offer["action"] == preview["missions"][1]["action"] and price_offer["durationSeconds"] == 600
    query(f"UPDATE place_observations SET valid_until = clock_timestamp() WHERE observation_id = '{observation}'")
    assert json.loads(request("GET", endpoint, Cookie=cookie)[2])["outcome"] == "no_candidate"
    empty = inventory("test", run, fixture_id("player"))
    assert empty["participant"] == {"status": "ready", "remaining": 0}
    assert empty["validMissionsNow"] == 1
    assert empty["excludedSlots"] == {"already_issued": 2, "observation_expired": 1}
    assert "유효한 가격 관측" in generate(succeed=False)
    print("지도 지물과 발급 수량 분리, 참가 이력·다른 문구의 동일 미션과 기간 만료, 코스 등록과 수락을 확인했습니다.")

def verify(port):
    origin = f"http://127.0.0.1:{port}"
    secret = secrets.token_hex(32)
    with (PG["disposable_database"](trace_sql=True) as pg_socket,
          disposable_web_issuer() as oidc):
        db_log = Path(pg_socket).resolve() / "pg.log"
        app_log = Path(pg_socket).resolve() / "next-server.log"
        egress_log = Path(pg_socket).resolve() / "egress.log"
        guarded_node = ["node", "--require", str(ROOT / "verification/loopback-only.cjs")]
        psql = ["psql", "-XqAt", "-h", str(pg_socket), "-d", "postgres", "-v", "ON_ERROR_STOP=1"]

        def query(sql):
            return subprocess.check_output(psql, input=sql, text=True, timeout=15, env=PG["ENV"]).strip()

        for migration in sorted((ROOT / "db/migrations").glob("[0-9][0-9][0-9]_*.sql")):
            query(migration.read_text())
        query((ROOT / "verification/fixtures/quest-courses.sql").read_text())
        query(f"""INSERT INTO participant_web_identities (issuer, subject, account_id)
                  VALUES ('{oidc["settings"]["LOCATIONQUEST_OIDC_ISSUER"]}', 'enrolled-player', md5('player')::uuid)""")
        provision_runtime_roles(psql, PG["ENV"])
        writes = measure_writes(query, db_log)

        def local_database_url(role, database="postgres"):
            return f"postgresql://{role}@localhost/{database}?host={pg_socket}&application_name=locationquest-web"

        app_env = {
                **os.environ,
                "LOCATIONQUEST_MCP": "on",
                "LOCATIONQUEST_MCP_ORIGIN": origin,
                # The checks change what the health answer reports and read it at once. check_hosted_server.py keeps the deployed minute.
                "LOCATIONQUEST_HEALTH_SECONDS": "0",
                # The cleanup after a photo or an acceptance would add its own writes to the counted ones; check_job_runs runs it directly.
                "LOCATIONQUEST_CLEANUP": "off",
                **oidc["settings"],
                "DATABASE_URL": local_database_url(WEB_ROLE),
                "LOCATIONQUEST_LOCAL_ORIGIN": origin,
                "LOCATIONQUEST_LOCAL_SECRET": secret,
                "LOCATIONQUEST_OFFER_KEY": secrets.token_urlsafe(32),
                "LOCATIONQUEST_OPERATOR_KEY": secrets.token_urlsafe(32),
                "LOCATIONQUEST_LOCAL_ACCOUNT": fixture_id("player"),
                "LOCATIONQUEST_LOCAL_FILES": str(Path(pg_socket).resolve() / "objects"),
                "NEXT_TELEMETRY_DISABLED": "1",
                "LOCATIONQUEST_TEST_DB_SOCKET": str(pg_socket / ".s.PGSQL.5432"),
                "LOCATIONQUEST_TEST_EGRESS_LOG": str(egress_log),
        }
        worker_env = {key: app_env[key] for key in ("PATH", "LOCATIONQUEST_LOCAL_FILES", "LOCATIONQUEST_TEST_DB_SOCKET",
                                                    "LOCATIONQUEST_TEST_EGRESS_LOG")}
        worker_env["LOCATIONQUEST_EVIDENCE_DATABASE_URL"] = local_database_url(WORKER_ROLE)
        owner_env = {**app_env, "DATABASE_URL": local_database_url(PG["ENV"].get("USER", "postgres"))}
        with app_log.open("wb") as server_output:
            app = subprocess.Popen(
                [*guarded_node, str(ROOT / "node_modules/.bin/next"), "start", "--hostname", "127.0.0.1", "--port", str(port)],
                cwd=ROOT, stdout=server_output, stderr=subprocess.STDOUT, env=app_env,
            )


        def request(method, path, body=None, raw=False, header_pairs=False, **headers):
            with closing(HTTPConnection("127.0.0.1", port, timeout=5)) as client:
                client.request(method, path, body=body, headers=headers)
                response = client.getresponse()
                value = response.read()
                response_headers = response.getheaders()
                return response.status, response_headers if header_pairs else dict(response_headers), value if raw else value.decode()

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
            check_security_probe(port)
            browser_env = {**os.environ, "LOCATIONQUEST_TEST_ORIGIN": origin, "LOCATIONQUEST_TEST_SECRET": secret}

            status, _, html = request("GET", "/")
            assert status == 200 and map_path in html
            status, _, html = request("GET", map_path)
            assert status == 200 and "/game-map/assets/" in html
            print(f"게임 지도 스크립트·스타일 {check_map_bundle(request, html)}개의 HTTP 형식과 빌드 바이트가 일치했습니다.")
            check_operator_headers(request)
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
            def operator_session():
                status, headers, _ = request("POST", "/api/local-session", Origin=origin, Authorization="Bearer " + secret)
                assert status == 200, status
                return next(value.split(";", 1)[0] for name, value in headers.items() if name.lower() == "set-cookie")

            cookie = operator_session()

            assert request("GET", path)[0] == 401
            before_writes = writes()
            status, _, proposed = request("GET", path, Cookie=cookie)
            assert status == 200
            proposal = json.loads(proposed)
            assert proposal["outcome"] == "offer" and proposal["offer"]["durationSeconds"] == 300
            assert proposal["offer"]["action"] == "공원 입구 표지판 전체를 찍으세요."
            token = proposal["offer"]["offerToken"]
            status, _, html = request("GET", "/runs/" + fixture_id("morning"), Cookie=cookie)
            assert status == 200 and "미션 수락" in html and "<time " not in html
            assert request("GET", path, Cookie=cookie)[0] == 200
            assert writes() - before_writes == 0
            assert query("SELECT count(*) FROM quest_issues") == "0"
            check_hosted_offer(query, app_env, guarded_node, fixture_id("morning"), token, app_log.with_name("hosted.log"))

            def start(key, run="morning", offered=token):
                return request("POST", "/api/runs/" + fixture_id(run) + "/quests",
                               json.dumps({"offerToken": offered}), Origin=origin, Cookie=cookie,
                               **{"Idempotency-Key": key, "Content-Type": "application/json"})

            assert request("POST", path, Origin="http://outside.invalid", Cookie=cookie)[0] == 403
            assert request("POST", path, Origin=origin, Cookie=cookie, **{"Sec-Fetch-Site": "cross-site"})[0] == 403
            assert request("POST", path, Origin=origin, Cookie=cookie, **{"Sec-Fetch-Site": "same-site"})[0] == 403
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
            assert "코스 보기" in html and "OpenRouter" not in html
            status, _, inbox = request("GET", "/runs/" + fixture_id("morning"), Cookie=cookie)
            assert status == 200 and "미션 열기" in inbox and 'href="/quests/' + issue + '"' in inbox
            assert "미션 수락" not in inbox
            check_mcp_lab(request, query, writes, origin, app_env, guarded_node, issue, fixture_id("player"), cookie, (app_log, db_log))
            from check_mcp_courses import check_mcp_courses; check_mcp_courses(request, query, origin, fixture_id("morning"))
            from check_mcp_review import check_mcp_review; check_mcp_review(request, query, origin, fixture_id("morning"), app_env["LOCATIONQUEST_OFFER_KEY"], WEB_ROLE)
            print(subprocess.run(["node", "--experimental-strip-types", "--no-warnings", "verification/check-client-metadata.mjs"], cwd=ROOT, check=True,
                                 timeout=60, capture_output=True, text=True).stdout.strip())
            from check_ai_connect_screen import check_ai_connect_screen; check_ai_connect_screen(request, origin, cookie)
            from check_ai_guide import check_ai_guide; check_ai_guide(request, origin, cookie)
            obsolete = "/api/quests/" + issue + "/hint"
            before_writes = writes()
            assert request("GET", obsolete, Cookie=cookie)[0] == 404
            assert request("POST", obsolete, Cookie=cookie, Origin=origin)[0] == 404
            assert writes() == before_writes
            if os.environ.get("LOCATIONQUEST_TEST_BROWSER") == "1":
                def browser_phase(phase, browser_issue):
                    subprocess.run(["node", "verification/check-browser.mjs"], cwd=ROOT, env={
                        **browser_env, "LOCATIONQUEST_TEST_RUN": fixture_id("morning"), "LOCATIONQUEST_TEST_DB_LOG": str(db_log),
                        "LOCATIONQUEST_TEST_PHASE": phase, "LOCATIONQUEST_TEST_ISSUE": browser_issue,
                    }, check=True, timeout=45)

                before_writes, log_from = writes(), db_log.stat().st_size
                browser_phase("camera", issue)
                camera_writes = [line.split("lq_row_write ", 1)[1] for line in db_log.read_bytes()[log_from:].decode(errors="replace").splitlines()
                                 if "[locationquest-web] LOG:" in line and "lq_row_write" in line]
                # two sessions and keys, one discarded session, then six receipt writes
                assert writes() - before_writes == 11, camera_writes
                assert query("SELECT count(*) FROM quest_start_requests") == "2"
                assert query("SELECT count(*) FROM quest_issues") == "1"
                assert query("SELECT count(*) FROM quest_submissions") == "1"
                assert query("SELECT count(*) FROM evidence_files WHERE media_type = 'image/jpeg' AND byte_count > 0") == "1"
                assert query("SELECT count(*) FROM evidence_jobs WHERE state = 'queued'") == "1"
                # Local visit counts live beside the photo. Accept only that SQLite file and the exact receipt.
                storage = Path(app_env["LOCATIONQUEST_LOCAL_FILES"])
                photo_key, byte_count, digest = query("SELECT object_key, byte_count, encode(sha256, 'hex') FROM evidence_files").split("|")
                photo = storage / str(UUID(photo_key))
                entries = set(storage.iterdir())
                visits = storage / "visits.sqlite"
                if visits in entries:
                    with visits.open("rb") as stream:
                        assert stream.read(16) == b"SQLite format 3\0"
                    entries.remove(visits)
                assert entries == {photo}, [entry.name for entry in entries]
                payload = photo.read_bytes()
                assert payload.startswith(b'\xff\xd8\xff') and len(payload) == int(byte_count)
                assert hashlib.sha256(payload).hexdigest() == digest
                metadata = subprocess.check_output([*guarded_node, "--input-type=module", "-e", """
                    import sharp from 'sharp';
                    const { format, exif } = await sharp(process.argv[1]).metadata();
                    console.log(JSON.stringify({ format, hasExif: Boolean(exif) }));
                """, str(photo)], cwd=ROOT, env=app_env, text=True, timeout=10)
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
                original = photo.with_suffix(".saved")
                photo.rename(original)
                try:
                    photo.write_bytes(b"storage unreadable as a photo")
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
                    original.replace(photo)
                worker = subprocess.check_output([*guarded_node, "scripts/process-evidence-jobs.mjs"], cwd=ROOT, env=worker_env,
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
                status, _, small = request("GET", preview + "?size=small", raw=True, Cookie=cookie)
                assert status == 200 and small[8:12] == b"WEBP" and len(small) < len(image)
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
                assert 'approved fresh"' in html and "다음 미션 보기" in html
                award = query("SELECT award_id FROM test_reward_awards")
                home = request("GET", "/", Cookie=cookie)[2]
                assert 'href="/quests/' + issue + '"' in home and "새로 성공한 미션" in home
                before_writes = writes()
                with ThreadPoolExecutor(2) as pool:
                    claims = list(pool.map(lambda _: request("POST", "/api/rewards/" + award + "/claim",
                                                             Origin=origin, Cookie=cookie), range(2)))
                assert sorted(claim[0] for claim in claims) == [200, 201]
                assert claims[0][2] == claims[1][2]
                assert writes() - before_writes == 1
                assert query("SELECT count(*) FROM test_reward_claims") == "1"
                assert "새로 성공한 미션" not in request("GET", "/", Cookie=cookie)[2]
                html = request("GET", "/quests/" + issue, Cookie=cookie)[2]
                assert 'approved"' in html and "다음 미션 보기" in html
                subprocess.run(["node", "verification/check-far-offer.mjs", origin, fixture_id("morning")], cwd=ROOT, env=browser_env, check=True, timeout=45)
                subprocess.run(["node", "--no-warnings", "verification/check-help-and-errors.mjs", origin, fixture_id("morning")], cwd=ROOT, env=browser_env, check=True, timeout=90)
                subprocess.run(["node", "verification/check-taps.mjs", origin], cwd=ROOT, env=browser_env, check=True, timeout=45)
                subprocess.run(["node", "verification/check-a11y.mjs", origin, fixture_id("morning"), issue], cwd=ROOT, env=browser_env, check=True, timeout=180)
                subprocess.run(["node", "verification/check-a11y.mjs", origin, fixture_id("morning"), issue, "webkit"], cwd=ROOT, env=browser_env, check=True, timeout=180)
                subprocess.run(["node", "--conditions=react-server", "--experimental-strip-types", "--no-warnings", "verification/check-legal-pages.mjs"], cwd=ROOT, check=True, timeout=30)
                subprocess.run(["node", "verification/check-sound.mjs"], cwd=ROOT, check=True, timeout=90)
                subprocess.run(["node", "verification/check-page-policies.mjs", origin], cwd=ROOT, env=browser_env, check=True, timeout=300)
                subprocess.run(["node", "verification/check-search-meta.mjs", origin], cwd=ROOT, env=browser_env, check=True, timeout=45)
                subprocess.run(["node", "--no-warnings", "verification/check-course-facts.mjs"], cwd=ROOT, check=True, timeout=45)
                subprocess.run(["node", "--no-warnings", "verification/check-city-map.mjs"], cwd=ROOT, check=True, timeout=45)
                subprocess.run(["node", "--no-warnings", "verification/check-draft-walks.mjs"], cwd=ROOT, check=True, timeout=60)
                subprocess.run(["node", "--no-warnings", "verification/check-review-sign-in.mjs"], cwd=ROOT, check=True, timeout=30)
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
                assert status == 200 and json.loads(exhausted)["offer"]["retry"]
                print("쓰기 행 수. 수락 동시 2건 3행, 재촬영을 포함한 촬영 세션 5행, 사진 접수 6행, 승인 5행, 동시 수령 1행.")
            check_exhausted_review(request, query, origin, cookie)
            check_photo_reuse(request, query, cookie)
            check_evidence_review(request, query, writes, origin, cookie, guarded_node, worker_env, PG["create_inspection_fixture"])
            check_worker_recovery(query, writes, guarded_node, worker_env, PG["create_inspection_fixture"])
            check_service_health(request, query, app_log, guarded_node, owner_env, worker_env, cookie)
            check_generated_course(request, query, writes, origin, cookie, Path(pg_socket).resolve() / "reviewed-course.json",
                                   guarded_node, owner_env)
            check_quest_cms(request, query, origin, cookie, fixture_id)
            check_program_admin(request, query, origin, cookie, fixture_id)
            check_places(request, query, origin, cookie, fixture_id, issue)

            check_anonymous_accounts(request, query, fixture_id, oidc, (app_log, db_log))
            check_area_course(query, guarded_node, owner_env, fixture_id("visitor"))
            from check_all_courses import check_all_courses; check_all_courses(request, query)
            from check_demo_data import check_demo_data; check_demo_data(request, query, guarded_node, owner_env, local_database_url(WEB_ROLE))
            from check_course_address import check_course_address; check_course_address(request)
            from check_mcp_personal import check_mcp_personal; check_mcp_personal(request, query, origin)
            from check_mcp_cities import check_mcp_cities; check_mcp_cities(request, query, origin)
            from check_mcp_paused import check_mcp_paused; check_mcp_paused(query, guarded_node, app_env, ROOT)
            from check_mcp_operator import check_mcp_operator; check_mcp_operator(request, query, origin, fixture_id("player"), cookie)
            from check_personal_screens import check_personal_screens; check_personal_screens(request, query, origin, cookie, fixture_id("player"))

            def inspect_oidc_photo():
                return json.loads(subprocess.check_output([*guarded_node, "scripts/process-evidence-jobs.mjs"], cwd=ROOT,
                                                          env=worker_env, text=True, timeout=12))

            image = (Path(pg_socket).resolve() / "evidence-fixtures/plain").read_bytes()
            def test_photo(tone):
                """One shot per tone. None is a covered lens."""
                return subprocess.check_output([*guarded_node, "--input-type=module", "-e", """
                import sharp from 'sharp';
                const tone = Number(process.argv[1]) || 0;
                const scene = sharp({ create: { width: 64, height: 48, channels: 3, background: { r: tone % 200, g: 90 + Math.floor(tone / 200), b: 60 } } });
                const sign = { input: { create: { width: 20, height: 16, channels: 3, background: 'white' } }, left: 8, top: 8 };
                process.stdout.write(await (process.argv[1] === 'None' ? scene : scene.composite([sign])).png().toBuffer());
                """, str(tone)], cwd=ROOT, env=app_env, timeout=10)

            photos = [test_photo(tone) for tone in (1020, 1060, 1100, 1140, 1180)]
            check_location_approval(request, query, inspect_oidc_photo, photos, json.loads((ROOT / "db/places/gyeongan.json").read_text()))
            check_ranking(request, query, fixture_id, json.loads((ROOT / "db/places/gyeongan.json").read_text()), cookie)
            check_journey(request, query, fixture_id, json.loads((ROOT / "db/places/gyeongan.json").read_text()))
            check_course_edition(request, query, origin, cookie, guarded_node, owner_env, fixture_id("player"))
            check_photo_holds(request, query, inspect_oidc_photo, test_photo, photos[0], cookie)
            check_second_chance(request, query, inspect_oidc_photo, test_photo)
            check_untimed_course(request, query)
            from check_skip_place import check_skip_place; check_skip_place(request, query, inspect_oidc_photo, test_photo, cookie, fixture_id("player"))
            check_access(request, query, photos[0])
            check_changed_records(request, query, inspect_oidc_photo, test_photo, Path(app_env["LOCATIONQUEST_LOCAL_FILES"]), origin, cookie)
            check_own_data(request, query, inspect_oidc_photo, test_photo, Path(app_env["LOCATIONQUEST_LOCAL_FILES"]), guarded_node, app_env, cookie)
            from check_service_screens import check_service_screens
            validation = os.environ.get("LQ_VALIDATION_OUT")
            game_checks = check_service_screens(query, guarded_node, app_env, validation)
            if validation:
                # 세 경로 주행과 서울 762조각 검사가 시험 운영자의 로그인 시간(1시간)을 넘을 수 있다.
                cookie = operator_session()
            check_visitor_reads(request, query, origin, cookie)
            check_phone(request, writes, origin, photos[0], test_photo(None), Path(app_env["LOCATIONQUEST_LOCAL_FILES"]), query, browser_env)
            check_failures(request, query, origin, cookie, db_log)
            from check_source_pipeline import check_source_pipeline; check_source_pipeline(request, query, origin, cookie, fixture_id, WEB_ROLE)
            from check_operations_settings import check_operations_settings; check_operations_settings(request, query, origin, cookie, fixture_id, PG["create_inspection_fixture"], psql, PG["ENV"], WEB_ROLE)
            from check_job_runs import check_job_runs; check_job_runs(request, query, origin, cookie, fixture_id, PG["create_inspection_fixture"], guarded_node, worker_env, psql, PG["ENV"], WEB_ROLE)
            from check_place_batches import check_place_batches; check_place_batches(request, query, origin, cookie, fixture_id)
            from check_features_composer import check_features_composer; check_features_composer(request, query, origin, cookie, fixture_id, psql, PG["ENV"], WEB_ROLE)
            from check_feature_missions import check_feature_missions; check_feature_missions(request, query, origin, cookie, fixture_id)
            from check_rule_candidates import check_rule_candidates; check_rule_candidates(request, query, origin, cookie, fixture_id)
            from check_feature_field_checks import check_feature_field_checks; check_feature_field_checks(request, query, origin, cookie, fixture_id, Path(app_env["LOCATIONQUEST_LOCAL_FILES"]), psql, PG["ENV"], WEB_ROLE)
            from check_source_editions import check_source_editions; check_source_editions(request, query, origin, cookie, fixture_id, psql, PG["ENV"], WEB_ROLE)
            from check_mcp_draft_review import check_mcp_draft_review; check_mcp_draft_review(request, query, origin, cookie, fixture_id)
            from check_program_invites import check_program_invites; check_program_invites(request, query, origin, cookie, fixture_id)
            from check_program_reports import check_program_reports; check_program_reports(request, query, origin, cookie, fixture_id)
            from check_operator_accounts import check_operator_login; admin = check_operator_login(request, query, guarded_node, owner_env, fixture_id)
            from check_operator_roles import check_operator_roles; check_operator_roles(request, query, fixture_id, WEB_ROLE, admin, guarded_node, owner_env)
            from check_cms_acceptance import check_cms_acceptance; check_cms_acceptance(request, query, fixture_id, WEB_ROLE, inspect_oidc_photo, test_photo(1300), [app_env[k] for k in ("LOCATIONQUEST_OPERATOR_KEY", "LOCATIONQUEST_OFFER_KEY", "LOCATIONQUEST_OIDC_CLIENT_SECRET", "LOCATIONQUEST_OIDC_COOKIE_KEY", "LOCATIONQUEST_LOCAL_SECRET", "DATABASE_URL")], WORKER_ROLE, admin)
            from check_hosted_server import check_hosted_server; check_hosted_server(query, app_env, guarded_node, db_log, fixture_id, app_log.with_name("hosted-server.log"))
            # Late: 523 more public places would change the counts the operator screen checks above read.
            from check_seoul_places import check_seoul_places; check_seoul_places(request, query, origin, guarded_node, owner_env, fixture_id("visitor"))
            if os.environ.get("LOCATIONQUEST_TEST_BROWSER") == "1": subprocess.run(["node", "verification/check-sign-out.mjs", str(port), fixture_id("acceptance entry program")], cwd=ROOT, env=browser_env, check=True, timeout=60)
            query("DELETE FROM participant_web_sessions")
            storage = Path(app_env["LOCATIONQUEST_LOCAL_FILES"])
            older_snapshot = storage.parent / "objects-before-two-submissions"
            shutil.copytree(storage, older_snapshot)
            check_web_oidc(request, query, fixture_id("morning"), oidc, (app_log, db_log), origin, cookie, image,
                           inspect_oidc_photo, writes)
            query("SET client_min_messages = warning; DROP FUNCTION trace_workflow_write() CASCADE;")
            check_restore(query, pg_socket)
            check_backup(query, local_database_url(PG["ENV"].get("USER", "postgres")))
            from check_account_move import check_account_move
            check_account_move(local_database_url(PG["ENV"].get("USER", "postgres")), Path(app_env["LOCATIONQUEST_LOCAL_FILES"]),
                               (WEB_ROLE, WORKER_ROLE), ["node"])
            restored_url = local_database_url(PG["ENV"].get("USER", "postgres"), "restored")
            check_evidence_snapshot(older_snapshot, storage, query, restored_url, guarded_node, worker_env)
            assert request("POST", "/api/local-session/end", Cookie=cookie, Origin="http://other.invalid")[0] == 403
            status, headers, _ = request("POST", "/api/local-session/end", Cookie=cookie, Origin=origin)
            assert status == 303 and any(name.lower() == "location" and value == "/" for name, value in headers.items())
            assert any(name.lower() == "set-cookie" and "lq_session=;" in value and "Max-Age=0" in value
                       for name, value in headers.items())
            assert request("GET", "/api/quests/" + issue)[0] == 401
            assert not egress_log.exists(), "An external connection was attempted"
            print("Next.js·사진 작업 실행기의 외부 연결 시도 0건.")
            print("Next.js 발급·재전송·동시 시작·키 충돌·인증과 Origin·퀘스트 GET·서버 렌더 통과.")
            if game_checks and any(row["status"] != "passed" for row in game_checks.values()):
                raise AssertionError("검증판 검사 중 실패가 있습니다.")

        finally:
            app.terminate()
            try:
                app.wait(timeout=8)
            except subprocess.TimeoutExpired:
                app.kill()
                app.wait(timeout=4)


if __name__ == "__main__":
    # Every server this run starts plays the whole game; check_service_screens.py starts the paused one (src/shared/service.ts).
    os.environ["LOCATIONQUEST_FULL_GAME"] = PG["ENV"]["LOCATIONQUEST_FULL_GAME"] = "on"
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
    from check_operator_accounts import check_operator_migration
    from check_team_queue import check_team_queue
    # These checks build their own throwaway repositories, databases and folders and never touch the app below: they run alongside
    # it (2026-12-13, about 90 s of the ship's lock). Each one still has to pass. They run one after another among themselves.
    def apart():
        check_team_release()
        check_migration_tool()
        check_operator_migration()
        check_team_artifacts(browser=os.environ.get("LOCATIONQUEST_TEST_BROWSER") == "1")
        check_team_queue()
        subprocess.run(["node", "verification/check-machine-lock.mjs"], cwd=ROOT, check=True, timeout=60)
        subprocess.run(["node", "--no-warnings", "verification/check-owner-variables.mjs"], cwd=ROOT, check=True, timeout=60)
        subprocess.run(["node", "--test", "--test-reporter=dot", "verification/check-mcp-deployment.mjs"], cwd=ROOT, check=True, timeout=60)
        # 2026-12-13 audit: a write's lost answer, a bad photo redirect, the map store's editions, a stopped check's database, and
        # Seoul regions without places.
        subprocess.run(["node", "--test", "--test-reporter=dot", "verification/check-server-faults.test.mjs", "verification/check-paused-api.test.mjs",
                        "verification/check-map-store-upload.test.mjs", "src/shared/ui/report-failure.test.mjs"], cwd=ROOT, check=True, timeout=120)
        subprocess.run([sys.executable, "verification/check_pg_termination.py"], cwd=ROOT, check=True, timeout=300)
        subprocess.run([sys.executable, "verification/check_seoul_places.py"], cwd=ROOT, check=True, timeout=60)
    with ThreadPoolExecutor(1) as pool:
        alongside = pool.submit(apart)
        verify(port)
        alongside.result()
    # After the app and its database have stopped. The check waits for any other frame check on this Mac and for the Mac to be quiet,
    # for up to 20 minutes each. Exit 75 means the Mac stayed busy: nothing above failed and the frames were not judged.
    # [프레임 회귀 검사](../FIELD-CHECK-GUIDE.md#프레임-회귀-검사)
    # While <team state>/frames-off exists (user instruction 2026-12-13, until 2026-12-15 00:50 KST) the frames are not measured at all:
    # no lock is waited for, and the ship records the commit in frames-pending as for a busy Mac. [프레임 측정 미룸](../INFRASTRUCTURE-MIGRATION-CANON.md#프레임-측정-미룸)
    common = Path(subprocess.check_output(["git", "rev-parse", "--path-format=absolute", "--git-common-dir"], cwd=ROOT, text=True).strip())
    if os.environ.get("LOCATIONQUEST_TEST_BROWSER") == "1" and Path(os.environ.get("LQ_TEAM_STATE") or common / "team").joinpath("frames-off").exists():
        print("3D 지도 프레임: frames-off(2026-12-13 사용자 지시)로 재지 않았습니다. 다른 검사는 모두 통과했습니다.", file=sys.stderr)
        sys.exit(75)
    if os.environ.get("LOCATIONQUEST_TEST_BROWSER") == "1":
        # Up to 20 minutes for another frame check, 30 for another project's GPU measurement, then the runs.
        frames = subprocess.run(["node", "verification/check-map-frames.mjs"], cwd=ROOT, timeout=5400)
        if frames.returncode == 75:
            print("3D 지도 프레임: 맥이 바빠 재지 못했습니다. 다른 검사는 모두 통과했습니다. 맥이 조용할 때 다시 배포하세요.", file=sys.stderr)
            sys.exit(75)
        if frames.returncode:
            raise subprocess.CalledProcessError(frames.returncode, frames.args)
