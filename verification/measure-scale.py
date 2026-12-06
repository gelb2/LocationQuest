"""Time the product's reads and writes against 5,000 participants and 100,000 missions on a disposable PostgreSQL."""
from contextlib import closing
from http.client import HTTPConnection
import json
import os
from pathlib import Path
import re
import runpy
import secrets
import socket as net
import statistics
import subprocess
import sys
import time

from check_runtime_roles import provision_runtime_roles, WEB_ROLE, WORKER_ROLE

ROOT = Path(__file__).resolve().parent.parent
PG = runpy.run_path(str(ROOT / "verification/check-postgres.py"))
PEOPLE, PLACES = 5000, 20

SEED = f"""
INSERT INTO account_roles SELECT md5('player')::uuid, role FROM unnest(ARRAY['quest_reviewer', 'place_admin', 'quest_publisher', 'quest_editor', 'super_admin']) role;
INSERT INTO programs (program_id, name, created_by, created_at, open_join)
  SELECT md5('scale ' || n)::uuid, '규모 ' || n, md5('player')::uuid, clock_timestamp(), true FROM generate_series(1, 5) n;
INSERT INTO places (place_id) SELECT md5('scale place ' || n)::uuid FROM generate_series(1, {PLACES * 5}) n;
INSERT INTO place_versions SELECT md5('scale version ' || n)::uuid, md5('scale place ' || n)::uuid, 1, '장소 ' || n, '정류장', 'scale', '주소', clock_timestamp() FROM generate_series(1, {PLACES * 5}) n;
UPDATE places SET status = 'active', current_public_version_id = v.place_version_id FROM place_versions v WHERE v.place_id = places.place_id AND v.area_code = 'scale';
INSERT INTO place_entrances SELECT md5('scale entrance ' || n)::uuid, md5('scale place ' || n)::uuid FROM generate_series(1, {PLACES * 5}) n;
INSERT INTO place_entrance_versions SELECT md5('scale place ' || n)::uuid, md5('scale version ' || n)::uuid, md5('scale entrance ' || n)::uuid, '입구', 37.4, 127.2, clock_timestamp() FROM generate_series(1, {PLACES * 5}) n;
INSERT INTO quest_identities SELECT md5('scale quest ' || n)::uuid, 'sign', md5('scale place ' || n)::uuid, md5('scale entrance ' || n)::uuid, 'whole' FROM generate_series(1, {PLACES * 5}) n;
INSERT INTO quest_copy_variants SELECT md5('scale copy ' || n)::uuid, 'scale', 'ko', 'neutral', sha256(n::text::bytea), 0, '장소 ' || n || ' 표지판 전체를 찍으세요.' FROM generate_series(1, {PLACES * 5}) n;
INSERT INTO quest_definitions SELECT md5('scale definition ' || n)::uuid, md5('scale quest ' || n)::uuid, md5('scale place ' || n)::uuid, md5('scale version ' || n)::uuid,
  md5('scale entrance ' || n)::uuid, NULL, NULL, md5('scale copy ' || n)::uuid, 1, 900 FROM generate_series(1, {PLACES * 5}) n;
INSERT INTO course_runs (run_id, program_id, course_version) SELECT md5('scale run ' || n)::uuid, md5('scale ' || n)::uuid, 1 FROM generate_series(1, 5) n;
INSERT INTO course_slots SELECT md5('scale run ' || (n - 1) / {PLACES} + 1)::uuid, (n - 1) % {PLACES} + 1, md5('scale definition ' || n)::uuid FROM generate_series(1, {PLACES * 5}) n;

INSERT INTO accounts (account_id) SELECT md5('walker ' || n)::uuid FROM generate_series(1, {PEOPLE}) n;
INSERT INTO account_credentials (account_id, nickname, password_hash, recovery_digest) SELECT md5('walker ' || n)::uuid, 'walker' || n, 'x', sha256(n::text::bytea) FROM generate_series(1, {PEOPLE}, 2) n;
INSERT INTO program_participations (participation_id, program_id, account_id) SELECT md5('joined ' || n)::uuid, md5('scale ' || n % 5 + 1)::uuid, md5('walker ' || n)::uuid FROM generate_series(1, {PEOPLE}) n;
-- The measured account is a participant with a full history.
INSERT INTO program_participations (participation_id, program_id, account_id) VALUES (md5('joined 0')::uuid, md5('scale 1')::uuid, md5('player')::uuid);
CREATE TEMP TABLE work AS SELECT md5('issue ' || n || ' ' || slot)::uuid AS id, n, slot, n % 5 * {PLACES} + slot AS quest,
  clock_timestamp() - (({PLACES} - slot) * 7 + n % 30) * interval '1 hour' AS at,
  CASE WHEN slot = {PLACES} AND n % 10 = 0 THEN 'in_review' WHEN slot % 7 = 0 THEN 'expired' ELSE 'approved' END AS state
  FROM generate_series(0, {PEOPLE}) n CROSS JOIN generate_series(1, {PLACES}) slot;
INSERT INTO quest_issues (issue_id, program_id, participation_id, run_id, quest_identity_id, definition_id, published_copy, started_at, deadline_at, state, state_version)
  SELECT id, md5('scale ' || n % 5 + 1)::uuid, md5('joined ' || n)::uuid, md5('scale run ' || n % 5 + 1)::uuid, md5('scale quest ' || quest)::uuid,
  md5('scale definition ' || quest)::uuid, '장소 표지판 전체를 찍으세요.', at, at + interval '15 minutes', state, 3 FROM work;
INSERT INTO capture_sessions (capture_session_id, issue_id, created_at, expires_at, state, distance_m, accuracy_m)
  SELECT md5('capture ' || id)::uuid, id, at, at + interval '2 minutes', 'consumed', CASE WHEN state = 'approved' THEN 5 ELSE 40 END, 8 FROM work WHERE state <> 'expired';
INSERT INTO quest_submissions SELECT md5('photo ' || id)::uuid, id, md5('capture ' || id)::uuid, 1, 'k', sha256('k'), at + interval '9 minutes',
  CASE state WHEN 'approved' THEN 'approved' ELSE 'pending' END FROM work WHERE state <> 'expired';
INSERT INTO evidence_files (submission_id, object_key, object_version, sha256, byte_count, media_type, inspection_state, preview_version)
  SELECT md5('photo ' || id)::uuid, gen_random_uuid(), 'v', sha256(id::text::bytea), 1000, 'image/jpeg', 'ready', 'p' FROM work WHERE state <> 'expired';
INSERT INTO quest_reviews (issue_id, submission_id, reviewer_id, request_key, state_version, decision, reason, reviewed_at)
  SELECT id, md5('photo ' || id)::uuid, '00000000-0000-4000-8000-000000000015', 'location', 3, 'approved', '촬영 지점 15m 안에서 찍은 사진입니다.', at + interval '10 minutes'
  FROM work WHERE state = 'approved';
INSERT INTO evidence_jobs (submission_id, state, attempt) SELECT md5('photo ' || id)::uuid, 'done', 1 FROM work WHERE state <> 'expired';
INSERT INTO test_reward_awards (award_id, issue_id, participation_id) SELECT md5('award ' || id)::uuid, id, md5('joined ' || n)::uuid FROM work WHERE state = 'approved';
INSERT INTO test_reward_claims (award_id) SELECT md5('award ' || id)::uuid FROM work WHERE state = 'approved' AND slot > 2;
ANALYZE;
"""


def free_port():
    with closing(net.socket()) as probe:
        probe.bind(("127.0.0.1", 0))
        return probe.getsockname()[1]


def main(rounds=15):
    port = free_port()
    origin, secret = f"http://127.0.0.1:{port}", secrets.token_hex(32)
    with PG["disposable_database"]() as pg_socket:
        psql = ["psql", "-XqAt", "-h", str(pg_socket), "-d", "postgres", "-v", "ON_ERROR_STOP=1"]

        def query(sql):
            return subprocess.check_output(psql, input=sql, text=True, env=PG["ENV"], timeout=120).strip()

        for path in sorted((ROOT / "db/migrations").glob("[0-9][0-9][0-9]_*.sql")):
            query(path.read_text())
        query((ROOT / "verification/fixtures/quest-courses.sql").read_text())
        provision_runtime_roles(psql, PG["ENV"], quiet=True)
        query(SEED)
        player, run = query("SELECT md5('player')::uuid, md5('scale run 1')::uuid").split("|")
        issue, photo = query("SELECT issue_id, submission_id FROM quest_submissions WHERE status = 'pending' LIMIT 1").split("|")
        own = query("SELECT md5('issue 0 1')::uuid")
        query("ALTER SYSTEM SET log_min_duration_statement = 0; ALTER SYSTEM SET log_line_prefix = '~~%u '; SELECT pg_reload_conf()")
        url = f"postgresql://{WEB_ROLE}@localhost/postgres?host={pg_socket}"
        env = {**os.environ, "DATABASE_URL": url, "LOCATIONQUEST_LOCAL_ORIGIN": origin, "LOCATIONQUEST_LOCAL_SECRET": secret,
               "LOCATIONQUEST_LOCAL_ACCOUNT": player, "LOCATIONQUEST_OFFER_KEY": secrets.token_urlsafe(32), "NEXT_TELEMETRY_DISABLED": "1"}
        app = subprocess.Popen(["node", "node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", str(port)],
                               cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

        def request(method, path, **headers):
            with closing(HTTPConnection("127.0.0.1", port, timeout=20)) as client:
                client.request(method, path, headers=headers)
                response = client.getresponse()
                response.read()
                return response.status, response.getheader("set-cookie")

        try:
            for _ in range(100):
                try:
                    request("GET", "/")
                    break
                except ConnectionRefusedError:
                    time.sleep(0.1)
            cookie = request("POST", "/api/local-session", Origin=origin, Authorization="Bearer " + secret)[1].split(";", 1)[0]
            pages = ["/", "/runs/" + run, "/quests/" + own, "/api/rankings", "/api/rankings?course=" + run, "/api/me/record", "/api/me/places", "/api/me/photos", "/account/data",
                     "/admin", "/admin/submissions", "/admin/submissions/" + photo, "/admin/submissions/decided", "/admin/outcomes", "/admin/places", "/admin/programs", "/admin/quests"]
            report = {"rows": json.loads(query("SELECT json_object_agg(relname, reltuples::int) FROM pg_class WHERE relkind = 'r' AND reltuples > 4000")), "ms": {}}
            for path in pages:
                times = []
                for _ in range(rounds):
                    begin = time.perf_counter()
                    status = request("GET", path, Cookie=cookie)[0]
                    times.append((time.perf_counter() - begin) * 1000)
                name = re.sub(r"[a-f0-9-]{36}", "…", path)
                report["ms"][name] = [status, round(statistics.median(times), 1)]
            query("UPDATE capture_sessions SET located_at = created_at - interval '27 days' WHERE distance_m IS NOT NULL; VACUUM ANALYZE capture_sessions")
            query("UPDATE capture_sessions SET distance_m = 5 FROM quest_submissions photo WHERE photo.capture_session_id = capture_sessions.capture_session_id AND status = 'pending'")
            for label, role, sql in (("photo approval", WORKER_ROLE, "SELECT approve_located_evidence(50)"),
                                     ("expire batch", WORKER_ROLE, "SELECT expire_due_quests(100)"),
                                     ("take job", WORKER_ROLE, "SELECT take_evidence_job()"),
                                     ("hourly cleanup", WORKER_ROLE, "SELECT remove_expired_sessions(1000)"),
                                     ("stop place", WEB_ROLE, f"SELECT * FROM set_place_availability('{player}', md5('scale place 3')::uuid, true, '공사', true)")):
                for _ in range(rounds):
                    subprocess.run([*psql, "-U", role, "-c", sql], env=PG["ENV"], check=True, capture_output=True, timeout=20)
        finally:
            app.terminate()
            app.wait(timeout=10)
        spent = {}
        for entry in (Path(pg_socket).resolve() / "pg.log").read_text().split("~~")[1:]:
            match = re.match(r"(lq_\w+) LOG:\s+duration: ([\d.]+) ms  (?:execute <unnamed>|statement): (.*)", entry, re.S)
            if match:
                spent.setdefault(" ".join(match[3].split())[:150], []).append(float(match[2]))
        ordered = sorted(((statistics.median(v), len(v), k) for k, v in spent.items()), reverse=True)
        report["sql"] = [[round(ms, 2), count, text] for ms, count, text in ordered[:18]]
        print(json.dumps(report, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main(*map(int, sys.argv[1:]))
