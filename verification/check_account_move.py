"""Rehearse moving to new accounts: the tested database and its photo folder go to an empty database on another PostgreSQL and an
empty photo folder with the commands of the runbook, and everything is compared. The old database stops writing for the copy and
gets its rights back afterwards, which is also the way back.
정본: [새 계정으로 옮기기](../INFRASTRUCTURE-MIGRATION-CANON.md#새-계정으로-옮기기)"""
import difflib
import hashlib
import json
from pathlib import Path
import runpy
import subprocess
import tempfile
import time

ROOT = Path(__file__).resolve().parent.parent
PG = runpy.run_path(str(ROOT / "verification/check-postgres.py"))
PSQL = ["psql", "-XqAt", "-v", "ON_ERROR_STOP=1"]
# What each runtime role may do, as rows that compare between two databases.
RIGHTS = """SELECT r.rolname, 'table', c.relname, p.privilege FROM pg_roles r CROSS JOIN pg_class c
  CROSS JOIN unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p(privilege)
  WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r' AND r.rolname = ANY(:'roles'::text[]) AND has_table_privilege(r.oid, c.oid, p.privilege)
UNION ALL SELECT r.rolname, 'column', c.relname || '.' || a.attname, p.privilege FROM pg_roles r CROSS JOIN pg_class c
  JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped CROSS JOIN unnest(ARRAY['INSERT', 'UPDATE']) p(privilege)
  WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r' AND r.rolname = ANY(:'roles'::text[])
    AND has_column_privilege(r.oid, c.oid, a.attnum, p.privilege) AND NOT has_table_privilege(r.oid, c.oid, p.privilege)
UNION ALL SELECT r.rolname, 'function', f.oid::regprocedure::text, 'EXECUTE' FROM pg_roles r CROSS JOIN pg_proc f
  WHERE f.pronamespace = 'public'::regnamespace AND r.rolname = ANY(:'roles'::text[]) AND has_function_privilege(r.oid, f.oid, 'EXECUTE')
UNION ALL SELECT r.rolname, 'setting', unnest(s.setconfig), '' FROM pg_roles r JOIN pg_db_role_setting s ON s.setrole = r.oid
  WHERE r.rolname = ANY(:'roles'::text[]) AND s.setdatabase IN (0, (SELECT oid FROM pg_database WHERE datname = current_database()))
  ORDER BY 1, 2, 3, 4;
SELECT 'drizzle', id, hash, created_at FROM drizzle.__drizzle_migrations ORDER BY id;
SELECT 'sequence', sequencename, last_value FROM pg_sequences WHERE schemaname = 'public' ORDER BY 2;"""


def check_account_move(source_url, source_files, roles, node):
    web, worker = roles
    steps = {}

    def timed(name, command, env, expect=0):
        began = time.perf_counter()
        result = subprocess.run(command, cwd=ROOT, env=env, text=True, capture_output=True, timeout=120)
        steps[name] = steps.get(name, 0) + time.perf_counter() - began
        assert result.returncode == expect, (name, result.stdout[-2000:], result.stderr[-2000:])
        return result.stdout

    def sql(socket_or_url, text, role=None, check=True):
        env = {**PG["ENV"], "PGHOST": str(socket_or_url), "PGDATABASE": "postgres", **({"PGUSER": role} if role else {})}
        return subprocess.run([*PSQL, "-v", f"roles={{{web},{worker}}}"], input=text, env=env, text=True, capture_output=True,
                              check=check, timeout=30)

    source_socket = source_url.split("host=", 1)[1].split("&", 1)[0]
    with PG["disposable_database"]() as target, tempfile.TemporaryDirectory(prefix="lq-move-") as folder:
        owner = PG["ENV"].get("USER", "postgres")
        target_url = f"postgresql://{owner}@localhost/postgres?host={target}"
        new_files, backup, dump = Path(folder) / "new-files", Path(folder) / "photos", Path(folder) / "move.dump"
        new_files.mkdir()
        old = {**PG["ENV"], "DATABASE_URL": source_url, "LOCATIONQUEST_LOCAL_FILES": str(source_files)}
        new = {**PG["ENV"], "DATABASE_URL": target_url, "LOCATIONQUEST_LOCAL_FILES": str(new_files)}
        version = sql(source_socket, "SELECT max(version) FROM schema_migrations").stdout.strip()
        # Production carries the drizzle baseline it got on 2026-12-05; a database the checks built from the files gets the same.
        if sql(source_socket, "SELECT to_regclass('drizzle.__drizzle_migrations') IS NULL").stdout.strip() == "t":
            sql(source_socket, timed("기준선", [*node, "scripts/apply-migrations.mjs", "--baseline", version], old))
            del steps["기준선"]
        before = sql(source_socket, RIGHTS).stdout

        # 1. The new database: runtime logins, then drizzle builds the schema and applies the runtime grants.
        sql(target, f"CREATE ROLE {web} LOGIN; CREATE ROLE {worker} LOGIN;")
        timed("새 DB 스키마", [*node, "scripts/apply-migrations.mjs", "--apply", web, worker, "0"], new)
        # 2. Photos before the stop: accepted photos never change, so most of them move while the service still runs.
        saved = json.loads(timed("사진 미리 복사", [*node, "scripts/copy-evidence.mjs", "save", str(backup)], old))
        assert saved["copied"] > 0 and saved["missing"] == saved["changed"] == 0, saved
        # 3. The old database stops writing: reads still answer, writes and the owner's functions are refused.
        stopped = time.perf_counter()
        out = timed("쓰기 멈춤", [*node, "scripts/apply-migrations.mjs", "--freeze", web, worker], old)
        assert "쓰기 멈춤" in out, out
        assert sql(source_socket, "SELECT count(*) > 0 FROM places", web).stdout.strip() == "t"
        refused = sql(source_socket, "INSERT INTO accounts DEFAULT VALUES", web, check=False)
        assert refused.returncode != 0 and "permission denied" in refused.stderr, refused.stderr
        # 4. Rows: a dump of the stopped database, put into the new one and compared row by row.
        timed("DB 백업", ["python3", "scripts/backup-database.py", str(dump)], old)
        out = timed("새 DB에 넣기", ["python3", "scripts/backup-database.py", "--into", str(dump)], new)
        assert "새 DB에 넣었습니다" in out and "원본과 같습니다" in out, out
        # 5. Photos accepted before the stop and not yet copied, then into the new folder. A second pass copies nothing.
        delta = json.loads(timed("사진 나머지 복사", [*node, "scripts/copy-evidence.mjs", "save", str(backup)], old))
        restored = json.loads(timed("새 저장소에 사진", [*node, "scripts/copy-evidence.mjs", "restore", str(backup)], new))
        downtime = time.perf_counter() - stopped
        again = json.loads(timed("새 저장소 다시 확인", [*node, "scripts/copy-evidence.mjs", "restore", str(backup)], new))
        assert restored["copied"] == saved["copied"] + delta["copied"] and restored["missing"] == restored["changed"] == 0, restored
        assert again == {"copied": 0, "kept": restored["copied"], "missing": 0, "changed": 0}, again
        integrity = json.loads(timed("사진 해시 검사", [*node, "scripts/check-evidence-integrity.mjs"], new))
        assert not integrity["issues"] and integrity["originals"]["matched"] > 0, integrity
        # The same bytes under the same names as in the old folder.
        moved = {path.relative_to(new_files): hashlib.sha256(path.read_bytes()).hexdigest() for path in new_files.rglob("*") if path.is_file()}
        assert len(moved) == restored["copied"] and all(hashlib.sha256((source_files / name).read_bytes()).hexdigest() == digest
                                                         for name, digest in moved.items())
        # 6. Rights, the drizzle record and sequences match the old database as it was before the stop.
        after = sql(target, RIGHTS).stdout
        assert after == before and "|table|" in after and "|function|" in after, \
            [line for line in difflib.unified_diff(before.splitlines(), after.splitlines(), lineterm="", n=0)][:12]
        out = timed("새 DB 확인", [*node, "scripts/apply-migrations.mjs", "--check", web, worker], new)
        assert f"확인: 판본 {version}" in out and "db/runtime-grants.sql과 같음" in out, out
        # 7. The way back: the old database gets its rights again.
        timed("옛 DB 되돌리기", [*node, "scripts/apply-migrations.mjs", "--apply", web, worker, version], old)
        assert sql(source_socket, RIGHTS).stdout == before
    report = ", ".join(f"{name} {seconds:.1f}초" for name, seconds in steps.items())
    print(f"계정 이전 연습: 빈 새 DB와 새 사진 폴더로 옮겨 행·제약·인덱스·함수, 두 실행 역할의 권한과 설정, 드리즐 기록, 시퀀스, "
          f"사진 {restored['copied']}개의 해시가 같았습니다. 쓰기를 멈춘 시간 {downtime:.1f}초. {report}. 옛 DB는 권한을 되찾았습니다.")
    return steps, downtime


if __name__ == "__main__":
    # python3 verification/check_account_move.py <people>: a source made by the app itself. Needs `npm run build` first.
    # The people join, take missions, send photos and skip, as in the load measurement; the inspector makes the previews.
    import os
    import secrets
    import socket as sockets
    import sys
    sys.path.insert(0, str(ROOT / "verification"))
    sys.dont_write_bytecode = True
    from check_runtime_roles import WEB_ROLE, WORKER_ROLE, provision_runtime_roles
    from check_web_oidc import disposable_web_issuer
    people = sys.argv[1] if len(sys.argv) > 1 else "100"
    with PG["disposable_database"]() as source, disposable_web_issuer() as oidc:
        psql = [*PSQL, "-h", str(source), "-d", "postgres"]
        query = lambda text: subprocess.run(psql, input=text, text=True, env=PG["ENV"], check=True, capture_output=True).stdout.strip()
        for migration in sorted((ROOT / "db/migrations").glob("[0-9][0-9][0-9]_*.sql")):
            query(migration.read_text())
        query((ROOT / "verification/fixtures/quest-courses.sql").read_text())
        provision_runtime_roles(psql, PG["ENV"], quiet=True)
        url = lambda role: f"postgresql://{role}@localhost/postgres?host={source}"
        files = Path(source).resolve() / "objects"
        owner = PG["ENV"].get("USER", "postgres")
        env = {**PG["ENV"], **oidc["settings"], "DATABASE_URL": url(WEB_ROLE), "LOCATIONQUEST_LOCAL_FILES": str(files),
               "LOCATIONQUEST_OFFER_KEY": secrets.token_urlsafe(32), "LOCATIONQUEST_OPERATOR_KEY": secrets.token_urlsafe(32),
               "NEXT_TELEMETRY_DISABLED": "1"}
        admin = query("SELECT md5('visitor')::uuid")  # an account the fixture made
        query(f"INSERT INTO account_roles SELECT '{admin}', role FROM unnest(ARRAY['place_admin', 'quest_publisher']) role ON CONFLICT DO NOTHING")
        for area in sorted((ROOT / "db/places").glob("*.json")):
            subprocess.run(["node", "scripts/register-area-course.mjs", str(area), admin, "--publish"], cwd=ROOT,
                           env={**env, "DATABASE_URL": url(owner)}, check=True, capture_output=True)
        with sockets.socket() as free:
            free.bind(("127.0.0.1", 0))
            port = free.getsockname()[1]
        Path(f"/tmp/locationquest-sock-{port}").write_text(str(source))
        app = subprocess.Popen(["node", "node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", str(port)],
                               cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            for _ in range(100):
                if subprocess.run(["curl", "-sf", "-o", "/dev/null", f"http://127.0.0.1:{port}/api/health"]).returncode in (0, 22):
                    break
                time.sleep(0.2)
            load = subprocess.run(["node", "verification/measure-api-load.mjs", people], cwd=ROOT, env={**env, "LQ_PORT": str(port)},
                                  text=True, capture_output=True, timeout=600)
            assert load.returncode == 0, load.stderr[-2000:]
            worker = {**PG["ENV"], "LOCATIONQUEST_LOCAL_FILES": str(files), "LOCATIONQUEST_EVIDENCE_DATABASE_URL": url(WORKER_ROLE)}
            for _ in range(60):
                subprocess.run(["node", "scripts/process-evidence-jobs.mjs"], cwd=ROOT, env=worker, capture_output=True, timeout=120)
                if query("SELECT count(*) FROM evidence_jobs WHERE state NOT IN ('done', 'failed')") == "0":
                    break
        finally:
            app.terminate()
            app.wait(timeout=10)
            Path(f"/tmp/locationquest-sock-{port}").unlink(missing_ok=True)
        print(query("SELECT 'accounts ' || count(*) FROM accounts UNION ALL SELECT 'issues ' || count(*) FROM quest_issues "
                    "UNION ALL SELECT 'photos ' || count(*) FROM evidence_files UNION ALL SELECT 'database ' || pg_size_pretty(pg_database_size('postgres'))"))
        check_account_move(url(owner), files, (WEB_ROLE, WORKER_ROLE), ["node"])
