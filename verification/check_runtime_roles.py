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
    # What each login may do, one connection per login (ON_ERROR_STOP: any refusal fails the run). One psql per statement made the
    # commit hook's database check slow under load (2026-12-13).
    allowed = {
        WEB_ROLE: (
            ("SELECT current_user", WEB_ROLE),
            ("SHOW log_parameter_max_length", "0"), ("SHOW log_parameter_max_length_on_error", "0"),
            ("SHOW statement_timeout", "3500ms"), ("SHOW lock_timeout", "1500ms"),
            ("SELECT pg_catalog.has_table_privilege(current_user, 'capture_sessions', 'SELECT')", "t"),
            ("SELECT count(*) FROM (SELECT capture_session_id FROM capture_sessions LIMIT 0) s", "0"),
            # Game copy (068): the web reads versions and releases and writes only through the functions, which refuse an account without the role.
            ("SELECT count(*) FROM (SELECT item_id, version, content, status, origin, actor FROM argos_copy_versions LIMIT 0) s", "0"),
            ("SELECT count(*) FROM (SELECT revision, item_count, actor FROM argos_copy_releases LIMIT 0) s", "0"),
            ("SELECT outcome FROM save_argos_copy(NULL,'admin','[]')", "forbidden"),
            ("SELECT outcome FROM record_argos_copy_release(NULL,0,0)", "forbidden"),
            # A course's walking order is readable; the slots stay insert-only for the web (no update or delete).
            ("SELECT count(*) FROM (SELECT run_id, position, definition_id FROM course_slots ORDER BY run_id, position LIMIT 0) s", "0"),
            ("SELECT has_table_privilege(current_user, 'course_slots', 'UPDATE') OR has_table_privilege(current_user, 'course_slots', 'DELETE')", "f"),
            # The map courses (070): the web reads versions and saves only through the function, which refuses an account without the role.
            ("SELECT count(*) FROM (SELECT course, revision, content, actor, created_at FROM map_course_versions LIMIT 0) s", "0"),
            ("SELECT outcome FROM save_map_course(NULL,'argos',0,'{}')", "forbidden"),
        ),
        WORKER_ROLE: (
            ("SELECT current_user", WORKER_ROLE),
            ("SHOW log_parameter_max_length", "0"), ("SHOW log_parameter_max_length_on_error", "0"),
            ("SHOW statement_timeout", "3500ms"), ("SHOW lock_timeout", "1500ms"),
        ),
    }
    for role, checks in allowed.items():
        answers = run("".join(f"{sql};\n" for sql, _ in checks), role).stdout.splitlines()
        assert answers == [expected for _, expected in checks], (role, answers)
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
            "SELECT claim_operator_password('admin','s1.AAAAAAAAAAAAAAAAAAAAAA.BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB')",
            "SELECT password_hash FROM operator_accounts LIMIT 1",
            "SELECT password_hash FROM site_access_settings",
            "SELECT * FROM site_access_audit",
            "UPDATE site_access_settings SET version = version + 1",
            "DELETE FROM site_access_audit",
            "SELECT * FROM operator_sessions LIMIT 1",
            "SELECT begin_operator_totp(NULL)",
            "UPDATE operator_accounts SET totp_sealed = NULL",
            "CREATE TEMP TABLE no_temporary_tables (id int)",
            "INSERT INTO argos_copy_versions SELECT * FROM argos_copy_versions LIMIT 0",
            "UPDATE argos_copy_versions SET status = 'approved'",
            "DELETE FROM argos_copy_versions",
            "INSERT INTO argos_copy_releases SELECT * FROM argos_copy_releases LIMIT 0",
            "UPDATE argos_copy_releases SET item_count = 0",
            "DELETE FROM argos_copy_releases",
            # Source records change only through receive_source_snapshot and decide_place_candidate.
            "INSERT INTO source_snapshots SELECT * FROM source_snapshots LIMIT 0",
            "UPDATE source_snapshots SET title = title",
            "DELETE FROM source_snapshots",
            "INSERT INTO place_candidates SELECT * FROM place_candidates LIMIT 0",
            "UPDATE place_candidates SET state = 'published'",
            "DELETE FROM place_candidates",
            "INSERT INTO map_course_versions SELECT * FROM map_course_versions LIMIT 0",
            "UPDATE map_course_versions SET content = '{}'",
            "DELETE FROM map_course_versions",
        ),
        WORKER_ROLE: (
            "SELECT version FROM site_access_settings",
            "SELECT * FROM begin_site_access_attempt(decode(repeat('00', 32), 'hex'))",
            "SELECT account_id FROM accounts LIMIT 1",
            "SELECT * FROM participant_web_sessions LIMIT 1",
            "SELECT * FROM operator_accounts LIMIT 1",
            "SELECT read_operator_session(NULL)",
            "SELECT * FROM argos_copy_versions LIMIT 1",
            "SELECT * FROM argos_copy_releases LIMIT 1",
            "SELECT * FROM save_argos_copy(NULL,'admin','[]')",
            "SELECT * FROM record_argos_copy_release(NULL,0,0)",
            "SELECT * FROM capture_sessions LIMIT 1",
            "SELECT * FROM issue_next_quest(NULL,NULL,'role-check',NULL)",
            "SELECT * FROM claim_test_reward(NULL,NULL)",
            "SELECT change_operator_role(NULL,NULL,'quest_editor',true,1,'role check')",
            "UPDATE evidence_files SET inspection_state = 'ready'",
            "CREATE TABLE public.no_schema_changes (id int)",
            "SELECT * FROM place_candidates LIMIT 1",
            "SELECT receive_source_snapshot(NULL,NULL,NULL,NULL,NULL)",
            "SELECT * FROM map_course_versions LIMIT 1",
            "SELECT * FROM save_map_course(NULL,'argos',0,'{}')",
        ),
    }
    # One connection per role, each statement on its own (autocommit, no stop at an error), its error read between markers. One psql per
    # statement made this 40 process starts, the larger part of the commit hook's database check under load (2026-12-13).
    for role, statements in forbidden.items():
        script = "".join(f"\\warn __lq_{number}__\n{sql};\n" for number, sql in enumerate(statements)) + "\\warn __lq_end__\n"
        errors = subprocess.run([*psql, "-U", role, "-v", "ON_ERROR_STOP=0"], input=script, env=env, text=True, capture_output=True,
                                timeout=30).stderr
        assert errors.rstrip().endswith("__lq_end__"), errors[-500:]
        for number, sql in enumerate(statements):
            answer = errors.split(f"__lq_{number}__\n", 1)[1].split("__lq_", 1)[0]
            assert "permission denied" in answer, (sql, answer)
    assert run("SELECT count(*) FROM take_evidence_job()", WORKER_ROLE).stdout.strip() == "0"
    if not quiet:
        print(f"분리한 PostgreSQL 두 연결에서 금지 동작 {sum(map(len, forbidden.values()))}건을 거절했습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
