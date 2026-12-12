"""Connect as the two runtime logins on the disposable PostgreSQL socket."""
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WEB_ROLE = "lq_fixture_web_runtime"
WORKER_ROLE = "lq_fixture_inspector_runtime"


def apply_runtime_grants(psql, env):
    command = [*psql, "-v", f"lq_web_role={WEB_ROLE}", "-v", f"lq_worker_role={WORKER_ROLE}",
               "-f", str(ROOT / "db/runtime-grants.sql")]
    result = subprocess.run(command, env=env, text=True, capture_output=True, timeout=10)
    assert result.returncode == 0, result.stderr


def provision_runtime_roles(psql, env, *, quiet=False):
    def run(sql, role=None, check=True):
        return subprocess.run([*psql, *(["-U", role] if role else [])], input=sql, env=env,
                              text=True, capture_output=True, check=check, timeout=10)

    run(f"CREATE ROLE {WEB_ROLE} LOGIN; CREATE ROLE {WORKER_ROLE} LOGIN;")
    apply_runtime_grants(psql, env)
    assert run("SELECT current_user", WEB_ROLE).stdout.strip() == WEB_ROLE
    assert run("SELECT current_user", WORKER_ROLE).stdout.strip() == WORKER_ROLE
    for role in (WEB_ROLE, WORKER_ROLE):
        assert run("SHOW log_parameter_max_length; SHOW log_parameter_max_length_on_error;", role).stdout.splitlines() == ["0", "0"]
        assert run("SHOW statement_timeout; SHOW lock_timeout;", role).stdout.splitlines() == ["3500ms", "1500ms"]
    assert run("SELECT pg_catalog.has_table_privilege(current_user, 'capture_sessions', 'SELECT')", WEB_ROLE).stdout.strip() == "t"
    run("SELECT capture_session_id FROM capture_sessions LIMIT 0", WEB_ROLE)
    # A course's walking order is readable; the slots stay insert-only for the web (no update or delete).
    run("SELECT run_id, position, definition_id FROM course_slots ORDER BY run_id, position LIMIT 0", WEB_ROLE)
    assert run("SELECT has_table_privilege(current_user, 'course_slots', 'UPDATE') OR has_table_privilege(current_user, 'course_slots', 'DELETE')",
               WEB_ROLE).stdout.strip() == "f"
    forbidden = {
        WEB_ROLE: (
            "INSERT INTO account_roles SELECT account_id, 'super_admin' FROM accounts LIMIT 1",
            "DELETE FROM operator_role_audit",
            "DELETE FROM course_availability_audit",
            "SELECT * FROM operator_access LIMIT 1",
            "DELETE FROM operator_access",
            "UPDATE evidence_files SET inspection_state = 'ready'",
            "UPDATE capture_sessions SET state = 'open'",
            "UPDATE places SET status = 'active'",
            "SELECT take_evidence_job()",
            "SELECT set_operator_password('admin','s1.AAAAAAAAAAAAAAAAAAAAAA.BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB','role check')",
            "SELECT password_hash FROM operator_accounts LIMIT 1",
            "SELECT password_hash FROM site_access_settings",
            "SELECT * FROM site_access_audit",
            "UPDATE site_access_settings SET version = version + 1",
            "DELETE FROM site_access_audit",
            "SELECT * FROM operator_sessions LIMIT 1",
            "UPDATE operator_accounts SET totp_sealed = NULL",
            "CREATE TEMP TABLE no_temporary_tables (id int)",
            # Source records change only through receive_source_snapshot and decide_place_candidate.
            "INSERT INTO source_snapshots SELECT * FROM source_snapshots LIMIT 0",
            "UPDATE source_snapshots SET title = title",
            "DELETE FROM source_snapshots",
            "INSERT INTO place_candidates SELECT * FROM place_candidates LIMIT 0",
            "UPDATE place_candidates SET state = 'published'",
            "DELETE FROM place_candidates",
        ),
        WORKER_ROLE: (
            "SELECT version FROM site_access_settings",
            "SELECT * FROM begin_site_access_attempt(decode(repeat('00', 32), 'hex'))",
            "SELECT account_id FROM accounts LIMIT 1",
            "SELECT * FROM participant_web_sessions LIMIT 1",
            "SELECT * FROM operator_accounts LIMIT 1",
            "SELECT read_operator_session(NULL)",
            "SELECT * FROM capture_sessions LIMIT 1",
            "SELECT * FROM issue_next_quest(NULL,NULL,'role-check',NULL)",
            "SELECT * FROM claim_test_reward(NULL,NULL)",
            "SELECT change_operator_role(NULL,NULL,'quest_editor',true,1,'role check')",
            "UPDATE evidence_files SET inspection_state = 'ready'",
            "CREATE TABLE public.no_schema_changes (id int)",
            "SELECT * FROM place_candidates LIMIT 1",
            "SELECT receive_source_snapshot(NULL,NULL,NULL,NULL,NULL)",
        ),
    }
    for role, statements in forbidden.items():
        for sql in statements:
            rejected = run(sql, role, check=False)
            assert rejected.returncode != 0 and "permission denied" in rejected.stderr, (sql, rejected.stderr)
    assert run("SELECT count(*) FROM take_evidence_job()", WORKER_ROLE).stdout.strip() == "0"
    if not quiet:
        print(f"분리한 PostgreSQL 두 연결에서 금지 동작 {sum(map(len, forbidden.values()))}건을 거절했습니다.")
