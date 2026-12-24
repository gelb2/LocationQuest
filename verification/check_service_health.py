"""Interrupt the database the way a suspended host does, then check the health report, cleanup and migration command."""
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import shutil
import subprocess

from check_runtime_roles import WEB_ROLE, WORKER_ROLE

ROOT = Path(__file__).resolve().parent.parent


def check_service_health(request, query, app_log, guarded_node, owner_env, worker_env, cookie):
    # Pages and API routes share one pool per server. Before, each bundle kept its own and held 8 connections.
    # [참가자 동시 접속](../INFRASTRUCTURE-MIGRATION-CANON.md#참가자-동시-접속)
    with ThreadPoolExecutor(12) as people:
        answers = set(people.map(lambda n: request("GET", ("/", "/api/me/next")[n % 2], Cookie=cookie)[0], range(120)))
    held = int(query(f"SELECT count(*) FROM pg_stat_activity WHERE usename = '{WEB_ROLE}'"))
    assert answers == {200} and 0 < held <= 4, (answers, held)

    # A request can pick a connection the database has just closed.
    with ThreadPoolExecutor(4) as people:
        answers = people.map(lambda _: request("GET", "/api/rankings")[0], range(200))
        closed = sum(int(query(f"SELECT count(pg_terminate_backend(pid)) FROM pg_stat_activity WHERE usename = '{WEB_ROLE}'")) for _ in range(10))
        assert closed > 0 and set(answers) == {200}
    log = app_log.read_text()
    assert "Idle database connection closed 57P01" in log and "terminating connection" not in log

    def health():
        status, _, body = request("GET", "/api/health")
        return status, {name for name, good in json.loads(body).items() if not good}

    latest = max(int(path.name[:3]) for path in (ROOT / "db/migrations").glob("[0-9][0-9][0-9]_*.sql"))
    assert query("SELECT max(version), count(*) FROM schema_migrations") == f"{latest}|{latest}", "a migration did not record its number"
    assert health() == (200, set())
    plan = [*guarded_node, "scripts/apply-migrations.mjs"]
    # The file-by-file build has no drizzle record, like production before the baseline. The baseline records it without running a file.
    assert query(subprocess.check_output([*plan, "--baseline", str(latest)], cwd=ROOT, text=True, timeout=10)).splitlines()[-1] == f"LQ_DONE_BASELINE_V{latest}"
    assert json.loads(subprocess.check_output(plan, cwd=ROOT, env=owner_env, text=True, timeout=10)) == {"applied": latest, "recorded": latest, "pending": []}
    query(f"DELETE FROM schema_migrations WHERE version = {latest}")
    assert health() == (503, {"schema"})
    # The two records disagree, so nothing runs.
    refused = subprocess.run([*plan, "--apply", WEB_ROLE, WORKER_ROLE], cwd=ROOT, env=owner_env, text=True, capture_output=True, timeout=20)
    assert refused.returncode and "드리즐 기록" in refused.stderr, refused.stderr[-300:]
    query(f"INSERT INTO schema_migrations VALUES ({latest})")
    applied = subprocess.check_output([*plan, "--apply", WEB_ROLE, WORKER_ROLE], cwd=ROOT, env=owner_env, text=True, timeout=20)
    assert "실행 권한 적용" in applied and json.loads(applied.splitlines()[0])["pending"] == []

    # The SQL an operator pastes into a console gives a database at the previous version the same objects and rights.
    query("CREATE DATABASE by_hand")
    rights = """SELECT string_agg(line, '|' ORDER BY line) AS found FROM (
      SELECT relname || ' ' || coalesce(relacl::text, '') AS line FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'S')
      UNION ALL SELECT attrelid::regclass || '.' || attname || ' ' || coalesce(attacl::text, '') FROM pg_attribute JOIN pg_class ON pg_class.oid = attrelid
        WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' AND attnum > 0 AND NOT attisdropped
      UNION ALL SELECT oid::regprocedure || ' ' || coalesce(proacl::text, '') || md5(prosrc) FROM pg_proc
        WHERE pronamespace = 'public'::regnamespace AND proname <> 'trace_workflow_write'
      UNION ALL SELECT (SELECT rolname FROM pg_roles WHERE pg_roles.oid = setrole) || setconfig::text FROM pg_db_role_setting
        WHERE setdatabase = (SELECT oid FROM pg_database WHERE datname = current_database())) listed"""
    by_hand = subprocess.check_output([*guarded_node, "--input-type=module", "-e", """
        import { execFileSync } from 'node:child_process';
        import { readdirSync, readFileSync } from 'node:fs';
        import pg from 'pg';
        const [web, worker, rights] = process.argv.slice(1), client = new pg.Client({ connectionString: process.env.DATABASE_URL });
        await client.connect();
        const names = readdirSync('db/migrations').filter(name => /^\\d{3}_.*\\.sql$/u.test(name)).sort(), last = Number(names.pop().slice(0, 3));
        for (const name of names) await client.query(readFileSync('db/migrations/' + name, 'utf8'));
        const tool = (...args) => execFileSync(process.execPath, ['scripts/apply-migrations.mjs', ...args], { encoding: 'utf8' });
        await client.query(tool('--baseline', String(last - 1)));
        await client.query(tool('--sql', web, worker, String(last - 2))).then(() => { throw new Error('A wrong version was accepted'); }, error => { if (!error.message.includes('적용된 판본')) throw error; });
        await client.query(tool('--sql', web, worker, String(last - 1)));
        const record = "SELECT string_agg(id || ' ' || hash || ' ' || created_at, ',' ORDER BY id) AS found FROM drizzle.__drizzle_migrations";
        console.log(JSON.stringify([(await client.query(rights)).rows[0].found, (await client.query(record)).rows[0].found]));
        await client.end();
    """, WEB_ROLE, WORKER_ROLE, rights], cwd=ROOT, env={**owner_env, "DATABASE_URL": owner_env["DATABASE_URL"].replace("/postgres?", "/by_hand?")},
        text=True, timeout=30).strip()
    by_hand, by_hand_record = json.loads(by_hand)
    by_hand = by_hand.strip()  # as psql's output below, which loses the space after the last column without rights
    expected = query(rights)
    assert WEB_ROLE + "=X/" in by_hand and by_hand == expected, set(by_hand.split("|")) ^ set(expected.split("|"))
    # The editor's steps leave the same drizzle record as the baseline of the full database.
    assert by_hand_record == query("SELECT string_agg(id || ' ' || hash || ' ' || created_at, ',' ORDER BY id) FROM drizzle.__drizzle_migrations")
    query("DROP DATABASE by_hand")

    # One upload was abandoned two days ago, one an hour ago, one three days ago and the storage cannot remove it, and one belongs to a receipt.
    storage = Path(worker_env["LOCATIONQUEST_LOCAL_FILES"])
    issue = query("SELECT issue_id FROM quest_submissions LIMIT 1")
    keys = query(f"""INSERT INTO capture_sessions (issue_id, created_at, expires_at, state)
      SELECT '{issue}', at, at, 'expired' FROM unnest(ARRAY[clock_timestamp() - interval '2 days', clock_timestamp() - interval '1 hour', clock_timestamp() - interval '3 days']) at
      RETURNING object_key""").split()
    query(f"INSERT INTO capture_requests SELECT issue_id, 'abandoned' || capture_session_id, capture_session_id FROM capture_sessions WHERE object_key IN ('{keys[0]}', '{keys[1]}')")
    for key in keys[:2]:
        (storage / key).write_bytes(b"upload")
    (storage / keys[2] / "stuck").mkdir(parents=True)
    kept = query("SELECT count(*) FROM capture_sessions WHERE state = 'consumed'")
    query("""INSERT INTO participant_web_identities VALUES ('anonymous', 'ended', md5('player')::uuid);
      INSERT INTO participant_web_sessions (token_digest, issuer, subject, account_id, expires_at)
      SELECT sha256(at::text::bytea), 'anonymous', 'ended', md5('player')::uuid, at FROM unnest(ARRAY[now() - interval '1 day', now() + interval '1 day']) at""")
    removed = json.loads(subprocess.check_output([*guarded_node, "--input-type=module", "-e", """
        import pg from 'pg';
        import { removeExpired } from './src/features/inspect-evidence/server/process-evidence.mjs';
        import { evidenceStore } from './src/shared/server/evidence-store.mjs';
        const pool = new pg.Pool({ connectionString: process.env.LOCATIONQUEST_EVIDENCE_DATABASE_URL, max: 1 });
        console.log(JSON.stringify(await removeExpired(pool, evidenceStore())));
        await pool.end();
    """], cwd=ROOT, env=worker_env, text=True, timeout=12))
    assert removed == {"uploads": 1, "sessions": 1, "failed": 1}, removed
    assert not (storage / keys[0]).exists() and (storage / keys[1]).exists()
    assert query("SELECT count(*) FROM capture_sessions WHERE state = 'consumed'") == kept
    query("DELETE FROM participant_web_identities WHERE subject = 'ended'")
    (storage / keys[1]).unlink()
    shutil.rmtree(storage / keys[2])
    query(f"DELETE FROM capture_requests WHERE request_key LIKE 'abandoned%'; DELETE FROM capture_sessions WHERE object_key IN ('{keys[1]}', '{keys[2]}')")
    print(f"DB가 연결 {closed}개를 끊는 동안 보낸 요청 200건이 모두 성공했습니다. 상태 점검이 빠진 DB 변경을 찾았고, 하루 지난 미접수 파일과 만료 세션만 지웠습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
