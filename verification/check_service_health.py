"""Interrupt the database the way a suspended host does, then check the health report, cleanup and migration command."""
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import subprocess

from check_runtime_roles import WEB_ROLE, WORKER_ROLE

ROOT = Path(__file__).resolve().parent.parent


def check_service_health(request, query, app_log, guarded_node, owner_env, worker_env):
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
    query(f"DELETE FROM schema_migrations WHERE version = {latest}")
    assert health() == (503, {"schema"})
    plan = [*guarded_node, "scripts/apply-migrations.mjs"]
    pending = json.loads(subprocess.check_output(plan, cwd=ROOT, env=owner_env, text=True, timeout=10))
    assert pending["applied"] == latest - 1 and [int(name[:3]) for name in pending["pending"]] == [latest]
    query(f"INSERT INTO schema_migrations VALUES ({latest})")
    applied = subprocess.check_output([*plan, "--apply", WEB_ROLE, WORKER_ROLE], cwd=ROOT, env=owner_env, text=True, timeout=20)
    assert "실행 권한 적용" in applied and json.loads(applied.splitlines()[0])["pending"] == []

    # One upload was abandoned two days ago, one an hour ago, and one belongs to a receipt.
    storage = Path(worker_env["LOCATIONQUEST_LOCAL_FILES"])
    issue = query("SELECT issue_id FROM quest_submissions LIMIT 1")
    keys = query(f"""INSERT INTO capture_sessions (issue_id, created_at, expires_at, state)
      SELECT '{issue}', at, at, 'expired' FROM unnest(ARRAY[clock_timestamp() - interval '2 days', clock_timestamp() - interval '1 hour']) at
      RETURNING object_key""").split()
    query(f"INSERT INTO capture_requests SELECT issue_id, 'abandoned' || capture_session_id, capture_session_id FROM capture_sessions WHERE object_key IN ('{keys[0]}', '{keys[1]}')")
    for key in keys:
        (storage / key).write_bytes(b"upload")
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
    assert removed == {"uploads": 1, "sessions": 1}, removed
    assert not (storage / keys[0]).exists() and (storage / keys[1]).exists()
    assert query("SELECT count(*) FROM capture_sessions WHERE state = 'consumed'") == kept
    query("DELETE FROM participant_web_identities WHERE subject = 'ended'")
    (storage / keys[1]).unlink()
    query(f"DELETE FROM capture_requests WHERE request_key LIKE 'abandoned%'; DELETE FROM capture_sessions WHERE object_key = '{keys[1]}'")
    print(f"DB가 연결 {closed}개를 끊는 동안 보낸 요청 200건이 모두 성공했습니다. 상태 점검이 빠진 DB 변경을 찾았고, 하루 지난 미접수 파일과 만료 세션만 지웠습니다.")
