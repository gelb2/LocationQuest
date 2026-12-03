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
from uuid import UUID

from check_place_api import check_places

ROOT = Path(__file__).resolve().parent.parent
PG = runpy.run_path(str(ROOT / "verification/check-postgres.py"))


def fixture_id(name):
    return str(UUID(hex=hashlib.md5(name.encode()).hexdigest()))


def verify(port):
    origin = f"http://127.0.0.1:{port}"
    secret = secrets.token_hex(32)
    with PG["disposable_database"]() as pg_socket:
        psql = ["psql", "-XqAt", "-h", str(pg_socket), "-d", "postgres", "-v", "ON_ERROR_STOP=1"]

        def query(sql):
            return subprocess.check_output(psql, input=sql, text=True, timeout=15, env=PG["ENV"]).strip()

        for migration in sorted((ROOT / "db/migrations").glob("[0-9][0-9][0-9]_*.sql")):
            query(migration.read_text())
        query((ROOT / "verification/fixtures/quest-courses.sql").read_text())

        app_env = {
                **os.environ,
                "DATABASE_URL": "postgresql://" + PG["ENV"].get("USER", "postgres") + "@localhost/postgres?host=" + str(pg_socket),
                "LOCATIONQUEST_LOCAL_ORIGIN": origin,
                "LOCATIONQUEST_LOCAL_SECRET": secret,
                "LOCATIONQUEST_LOCAL_ACCOUNT": fixture_id("player"),
                "LOCATIONQUEST_LOCAL_FILES": str(Path(pg_socket).resolve() / "objects"),
                "NEXT_TELEMETRY_DISABLED": "1",
        }
        app = subprocess.Popen(
            [str(ROOT / "node_modules/.bin/next"), "start", "--hostname", "127.0.0.1", "--port", str(port)],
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

            def start(key, run="morning"):
                return request("POST", "/api/runs/" + fixture_id(run) + "/quests",
                               Origin=origin, Cookie=cookie, **{"Idempotency-Key": key})

            assert request("POST", path, Origin="http://outside.invalid", Cookie=cookie)[0] == 403
            with ThreadPoolExecutor(2) as pool:
                first, other = pool.map(start, ["start-a", "start-b"])
            assert sorted([first[0], other[0]]) == [200, 201], (first[2], other[2])
            first_quest = json.loads(first[2])["quest"]
            assert json.loads(other[2])["quest"]["issueId"] == first_quest["issueId"]
            assert start("start-a")[0] == 200
            assert start("start-a", "repeat")[0] == 409
            assert query("SELECT count(*) FROM quest_issues") == "1"

            issue = first_quest["issueId"]
            assert request("GET", "/api/quests/" + issue)[0] == 401
            status, headers, response = request("GET", "/api/quests/" + issue, Cookie=cookie)
            assert status == 200
            assert any(key.lower() == "cache-control" and value == "private, no-store" for key, value in headers.items())
            assert json.loads(response)["deadlineAt"] == first_quest["deadlineAt"]
            status, _, html = request("GET", "/quests/" + issue, Cookie=cookie)
            assert status == 200 and "남은 시간" in html and "공원 입구 표지판 전체" in html
            if os.environ.get("LOCATIONQUEST_TEST_BROWSER") == "1":
                before = query("SELECT count(*) FROM quest_start_requests")
                subprocess.run(["node", "verification/check-browser.mjs"], cwd=ROOT, env={
                    **os.environ, "LOCATIONQUEST_TEST_ORIGIN": origin, "LOCATIONQUEST_TEST_SECRET": secret,
                    "LOCATIONQUEST_TEST_RUN": fixture_id("morning"),
                }, check=True, timeout=45)
                assert int(query("SELECT count(*) FROM quest_start_requests")) == int(before) + 1
                assert query("SELECT count(*) FROM quest_issues") == "1"
                assert query("SELECT count(*) FROM quest_submissions") == "1"
                assert query("SELECT count(*) FROM evidence_files WHERE media_type = 'image/jpeg' AND byte_count > 0") == "1"
                assert query("SELECT count(*) FROM evidence_jobs WHERE state = 'queued'") == "1"
                files = list((Path(pg_socket).resolve() / "objects").iterdir())
                assert len(files) == 1 and files[0].read_bytes().startswith(b'\xff\xd8\xff')
                worker = subprocess.check_output(["node", "scripts/process-evidence-jobs.mjs"], cwd=ROOT, env=app_env,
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
                saved = request("POST", endpoint + "/review", body=review_body, Origin=origin, Cookie=cookie, **review_headers)
                replayed = request("POST", endpoint + "/review", body=review_body, Origin=origin, Cookie=cookie, **review_headers)
                assert saved[0] == 201 and replayed[0] == 200 and saved[2] == replayed[2]
                assert json.loads(request("GET", "/api/quests/" + issue, Cookie=cookie)[2])["state"] == "approved"
                award = query("SELECT award_id FROM test_reward_awards")
                assert request("POST", "/api/rewards/" + award + "/claim", Origin=origin, Cookie=cookie)[0] == 201
                assert request("POST", "/api/rewards/" + award + "/claim", Origin=origin, Cookie=cookie)[0] == 200
                assert query("SELECT count(*) FROM test_reward_claims") == "1"
                assert "시험 포인트" in request("GET", "/quests/" + issue, Cookie=cookie)[2]
                print("비공개 미리보기·운영자 심사 권한·판정 재전송·시험 보상 수령을 실제 HTTP로 확인했습니다.")
            check_places(request, query, origin, cookie, fixture_id, issue)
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
