"""Run product migrations and issuance against a disposable Unix-socket PostgreSQL."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
import json
import os
from pathlib import Path
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time

from check_runtime_roles import provision_runtime_roles

ROOT = Path(__file__).resolve().parent.parent
# The production Neon's major version. LOCATIONQUEST_PG_MAJOR picks another one for a single run.
PG_MAJOR = int(os.environ.get("LOCATIONQUEST_PG_MAJOR", "18"))


def postgres_bin(major):
    """Homebrew's postgresql@<major>. Tools and the disposable server share the major version of the database they stand for."""
    for prefix in ("/opt/homebrew", "/usr/local"):
        folder = Path(prefix, "opt", f"postgresql@{major}", "bin")
        if (folder / "pg_ctl").is_file():
            return folder.resolve()
    raise SystemExit(f"PostgreSQL {major} 도구가 없습니다. brew install postgresql@{major}로 설치하세요.")


def with_postgres(env, major=PG_MAJOR):
    return {**env, "PATH": f"{postgres_bin(major)}:{env.get('PATH', '')}"}


ENV = with_postgres({key: value for key, value in os.environ.items() if not key.startswith("PG")})


def verify_site_access(query):
    first = "decode(repeat('1a', 32), 'hex')"
    other = "decode(repeat('2b', 32), 'hex')"

    def attempt(network):
        return query(
            f"SELECT concat(version, ':', password_hash IS NOT NULL, ':', retry_after > 0)"
            f" FROM begin_site_access_attempt({network});"
        )

    assert attempt(first) == "1:t:f"
    # 실패를 저장한 뒤 다음 요청을 보낸다. 다섯 번째 실패에서 잠근다.
    for _ in range(5):
        result = query(
            f"BEGIN; SELECT retry_after FROM begin_site_access_attempt({first});"
            f" SELECT record_site_access_failure({first}); COMMIT;"
        )
        assert result.splitlines()[0] == "0"
    assert attempt(first) == "1:f:t"
    assert attempt(other) == "1:t:f"
    assert query("SELECT action || ':' || count(*) FROM site_access_audit GROUP BY action ORDER BY action") == "failed:5\nlocked:1"
    query(f"UPDATE site_access_audit SET occurred_at = clock_timestamp() - interval '16 minutes' WHERE network = {first}")
    assert attempt(first) == "1:t:f"
    query(f"BEGIN; SELECT retry_after FROM begin_site_access_attempt({first}); SELECT record_site_access_failure({first}); COMMIT;")
    assert attempt(first) == "1:t:f"
    # 주소를 바꿔 가며 틀려도 모든 주소의 최근 10분 실패가 30번이면 새 시도를 받지 않는다(064). [보안 시험 기록](../records/SECURITY-PROBE-20261213.md)
    query("DELETE FROM site_access_audit")
    for network in [f"decode(repeat('{n:02x}', 32), 'hex')" for n in range(0x30, 0x36)]:
        for _ in range(5):
            assert query(f"BEGIN; SELECT retry_after FROM begin_site_access_attempt({network});"
                         f" SELECT record_site_access_failure({network}); COMMIT;").splitlines()[0] == "0"
    assert query("SELECT count(*) FROM site_access_audit WHERE action = 'failed'") == "30"
    assert attempt(other) == "1:f:t"
    # The wait counts from the earliest of the 30 failures, which took as long as the Mac was busy to make (573 and 589 seen on
    # 2026-12-13). Pinned a minute back in the same call, the wait is the 9 minutes left of that one, within the second the call takes.
    retry = int(query(f"UPDATE site_access_audit SET occurred_at = clock_timestamp() - interval '1 minute' WHERE action = 'failed';"
                      f" SELECT retry_after FROM begin_site_access_attempt({other})").splitlines()[-1])
    assert 539 <= retry <= 540, retry
    query("UPDATE site_access_audit SET occurred_at = clock_timestamp() - interval '11 minutes'")
    assert attempt(other) == "1:t:f"


class PsqlSession:
    """One psql process for many queries. Each query used to start its own psql: 273 of them took 29 of the check's 31 seconds at
    load 33 (2026-12-13), and the commit hook's 90 s limit ran out when many commits ran together. Each query still behaves as in its
    own connection: ON_ERROR_STOP ends the process at the first error (raised as CalledProcessError, and the next query starts a new
    one), and after each query a ROLLBACK and DISCARD ALL drop what it left (an open transaction, SET ROLE, settings, temporary
    tables). Not for queries that must run beside another: those start their own psql."""

    def __init__(self, psql, env):
        self.psql, self.env, self.process, self.count = psql, env, None, 0
        self.lock = threading.Lock()

    def _start(self):
        import queue
        self.process = subprocess.Popen(self.psql, env=self.env, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                        text=True, bufsize=1)
        self.lines = {"out": queue.Queue(), "err": queue.Queue()}
        for name, stream in (("out", self.process.stdout), ("err", self.process.stderr)):
            threading.Thread(target=lambda stream=stream, sink=self.lines[name]: [sink.put(line) for line in stream] + [sink.put(None)],
                             daemon=True).start()

    def _until(self, name, mark, timeout):
        lines = []
        while True:
            line = self.lines[name].get(timeout=timeout)
            if line is None or line.rstrip("\n") == mark:
                return lines, line is not None
            lines.append(line)

    def query(self, sql, timeout=12, suppress_error=False):
        with self.lock:
            if self.process is None or self.process.poll() is not None:
                self._start()
            self.count += 1
            done, clean = f"__lq_done_{self.count}__", f"__lq_clean_{self.count}__"
            self.process.stdin.write(f"{sql}\n;\n\\warn {done}\n\\echo {done}\nROLLBACK;\nDISCARD ALL;\n\\warn {clean}\n\\echo {clean}\n")
            self.process.stdin.flush()
            out, finished = self._until("out", done, timeout)
            err, _ = self._until("err", done, timeout)
            if not finished:
                self.process.wait(timeout=10)
                self.process = None
                if not suppress_error:
                    sys.stderr.write("".join(err))
                raise subprocess.CalledProcessError(3, self.psql, "".join(out), "".join(err))
            if not suppress_error:
                sys.stderr.write("".join(err))
            self._until("out", clean, timeout), self._until("err", clean, timeout)
            return "".join(out).strip()

    def close(self):
        if self.process and self.process.poll() is None:
            self.process.stdin.close()
            self.process.wait(timeout=10)


def run_checks(socket):
    psql = ["psql", "-XqAt", "-h", str(socket), "-d", "postgres", "-v", "ON_ERROR_STOP=1"]
    session = PsqlSession(psql, {**ENV, "PGAPPNAME": "locationquest-check"})

    def query(sql, app="locationquest-check", suppress_error=False):
        if app == "locationquest-check":
            return session.query(sql, suppress_error=suppress_error)
        return subprocess.check_output(
            psql, input=sql, text=True, timeout=12,
            env={**ENV, "PGAPPNAME": app},
            stderr=subprocess.PIPE if suppress_error else None,
        ).strip()

    def issue_query(player, run, request):
        return (f"SELECT outcome || ':' || coalesce(issue_id::text, '') FROM "
                f"issue_next_quest(md5('{player}')::uuid, md5('{run}')::uuid, '{request}');")

    for path in sorted((ROOT / "db/migrations").glob("[0-9][0-9][0-9]_*.sql")):
        query(path.read_text())
    query((ROOT / "verification/fixtures/quest-courses.sql").read_text())
    try:
        provision_runtime_roles(psql, ENV, quiet=True)
        runtime_access = True
    except (AssertionError, subprocess.CalledProcessError):
        runtime_access = False

    verify_site_access(query)

    # Two real sessions race for the same participant row. Release the owner
    # only after PostgreSQL reports the waiter blocked on the row.
    with subprocess.Popen(psql, env=ENV, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True) as owner:
        try:
            owner.stdin.write("BEGIN;\n" + issue_query("player", "morning", "first") + "\n")
            owner.stdin.flush()
            with ThreadPoolExecutor(1) as pool:
                first = pool.submit(owner.stdout.readline).result(timeout=5).strip()
            assert first.startswith("issued:"), first
            with ThreadPoolExecutor(1) as pool:
                waiter = pool.submit(query, issue_query("player", "morning", "second"), "locationquest-waiter")
                released = False
                try:
                    for _ in range(150):
                        if query("SELECT count(*) FROM pg_stat_activity WHERE application_name = 'locationquest-waiter' AND wait_event_type = 'Lock';") == "1":
                            released = True
                            break
                        if waiter.done():
                            break
                        time.sleep(0.02)
                    assert released, "The second PostgreSQL session never blocked"
                finally:
                    owner.stdin.write("COMMIT;\n")
                    owner.stdin.flush()
                second = waiter.result(timeout=5)
        finally:
            owner.stdin.close()
            owner.wait(timeout=10)
    first_id = first.split(":", 1)[1]

    observations = {
        "RUNTIME-DB-ACCESS": runtime_access,
        "QUEST-ONE-OPEN": second == "open:" + first_id and query("SELECT count(*) FROM quest_issues;") == "1",
        "QUEST-KEY-REPLAY": query(issue_query("player", "morning", "first")) == "replay:" + first_id
            and query(issue_query("player", "morning", "second")) == "replay:" + first_id
            and query(issue_query("player", "repeat", "first")) == "idempotency_conflict:",
        "QUEST-PARTICIPANT-OWNERSHIP": query(issue_query("outsider", "morning", "miss")) == "not_found:",
    }
    issued_other = query(issue_query("visitor", "morning", "first"))
    observations["QUEST-FIXED-COURSE"] = issued_other.startswith("issued:") and query(
        "SELECT count(DISTINCT definition_id) || ':' || count(DISTINCT issue_id) FROM quest_issues;"
    ) == "1:2"
    query(f"UPDATE quest_issues SET state = 'failed' WHERE issue_id = '{first_id}'::uuid;")
    observations["QUEST-PROGRAM-DEDUP"] = query(issue_query("player", "repeat", "new")) == "no_candidate:"
    query("SELECT merge_quest_identity(md5('market_sign')::uuid, md5('park_sign')::uuid);")
    observations["QUEST-MERGED-DEDUP"] = query(issue_query("player", "other", "other")) == "no_candidate:"
    observations["QUEST-SEASON-SCOPE"] = query(issue_query("player", "later season", "first")).startswith("issued:")
    observations["QUEST-DEADLINE-STORED"] = query(
        "SELECT bool_and(deadline_at - started_at = INTERVAL '300 seconds') FROM quest_issues;"
    ) == "t"
    late_run = query("SELECT issue_id FROM quest_issues WHERE run_id = md5('later season')::uuid")
    observations.update(verify_evidence(query, late_run))
    verify_resubmission(query, issued_other.split(":", 1)[1])
    verify_queue_progress(query)
    verify_inspection_exhaustion(query)
    offer_deadline_stored = verify_offer_acceptance(query)
    observations["QUEST-DEADLINE-STORED"] &= offer_deadline_stored
    query("INSERT INTO program_participations (program_id, account_id) VALUES "
          "(md5('season one')::uuid, md5('outsider')::uuid)")
    expired = query(issue_query("outsider", "repeat", "before-expiry")).split(":", 1)[1]
    assert expired
    query(f"""
        UPDATE quest_issues SET started_at = clock_timestamp() - INTERVAL '10 seconds',
                                deadline_at = clock_timestamp() - INTERVAL '1 second'
        WHERE issue_id = '{expired}'
    """)
    assert query(issue_query("outsider", "repeat", "after-expiry")) == "no_candidate:"
    assert query(f"SELECT state FROM quest_issues WHERE issue_id = '{expired}'") == "expired"
    verify_operator_roles(query)
    print(json.dumps(observations))


def verify_operator_roles(query):
    """Operator accounts apart from participants: `admin` comes with the migration, roles go to operator accounts only, and of two
    super administrators revoking themselves at once one stays. OPERATOR-SECURITY-CANON.md#최고관리자-계정"""
    query("""
      CREATE ROLE lq_fixture_web NOLOGIN;
      GRANT EXECUTE ON FUNCTION change_operator_account_role(uuid, uuid, text, boolean, integer, text),
        create_operator_account(uuid, text, text[], text, text) TO lq_fixture_web;
    """)
    assert query("SELECT ensure_admin_operator()") == "created"  # What the apply command does after the migrations
    admin = "'" + query("SELECT account_id FROM operator_accounts WHERE username = 'admin'") + "'::uuid"
    participant = "md5('outsider')::uuid"
    fixture_hash = "s1." + "A" * 22 + "." + "B" * 43
    assert query(f"SELECT has_password, enrolled FROM operator_accounts WHERE username = 'admin'") == "f|f"
    assert query(f"SELECT array_agg(role) FROM account_roles WHERE account_id = {admin}") == "{super_admin}"
    for sql in (f"SELECT set_operator_password('admin', '{fixture_hash}', '권한 시험')", "SELECT ensure_admin_operator()", f"INSERT INTO account_roles VALUES ({participant}, 'super_admin')",
                "DELETE FROM operator_role_audit", "SELECT password_hash FROM operator_accounts", "SELECT * FROM operator_sessions",
                "CREATE TABLE public.forbidden (id int)"):
        try:
            query("SET ROLE lq_fixture_web; " + sql, suppress_error=True)
        except subprocess.CalledProcessError as error:
            assert "permission denied" in error.stderr, error.stderr
        else:
            raise AssertionError("Restricted DB role ran a privileged statement")
    assert query("SET ROLE lq_fixture_web; SELECT change_operator_account_role(" + admin + ", " + participant +
                 ", 'quest_editor', true, 1, '참가자 계정')") == "not_operator"
    made = query("SET ROLE lq_fixture_web; SELECT outcome || ' ' || account_id FROM create_operator_account(" + admin +
                 f", 'second', ARRAY['super_admin'], '{fixture_hash}', '두 번째 담당자')")
    assert made.startswith("created "), made
    second = f"'{made.split()[1]}'::uuid"
    assert query("SET ROLE lq_fixture_web; SELECT outcome FROM create_operator_account(" + admin +
                 f", 'admin', ARRAY['quest_editor'], '{fixture_hash}', '같은 아이디')") == "taken"

    def revoke(account):
        return query("SET ROLE lq_fixture_web; SELECT change_operator_account_role(" + account + ', ' + account +
                     ", 'super_admin', false, 2, '동시 권한 철회')")

    with ThreadPoolExecutor(2) as pool:
        results = list(pool.map(revoke, (admin, second)))
    assert sorted(results) == ["changed", "last_super_admin"]
    assert query("SELECT count(*) FROM account_roles WHERE role = 'super_admin'") == "1"
    assert query("SELECT count(*) FROM operator_role_audit") == "3"
    revoked = admin if results[0] == "changed" else second
    assert query(f"SELECT change_operator_account_role({revoked}, {revoked}, 'quest_editor', true, 3, '철회된 권한')") == "forbidden"


def verify_evidence(query, issue):
    def capture(who, key):
        return query(
            "SELECT outcome || ':' || coalesce(session_id::text, '') || ':' || "
            "coalesce(upload_object::text, '') FROM "
            f"open_capture(md5('{who}')::uuid, '{issue}'::uuid, '{key}');"
        ).split(":")

    outcome, session, key = capture("player", "capture")
    assert outcome == "issued"
    assert capture("player", "capture")[:2] == ["replay", session]
    assert capture("player", "second-capture")[:2] == ["open", session]

    def finalize(who="player", digest="first", length=64, object_key=key, request="submit", suppress_error=False):
        return query(
            "SELECT outcome || ':' || coalesce(receipt_id::text, '') || ':' || "
            "coalesce(extract(epoch FROM receipt_at)::text, '') FROM finalize_evidence("
            f"md5('{who}')::uuid, '{issue}'::uuid, '{session}'::uuid, '{request}', "
            f"sha256('{digest}'::bytea), '{object_key}'::uuid, 'v1', "
            f"sha256('fixture image'::bytea), {length}, 'image/jpeg');",
            suppress_error=suppress_error,
        ).split(":")

    access = finalize(who="outsider")[0] == "not_found" and capture("outsider", "capture")[0] == "not_found"
    access = access and finalize(object_key="6fabbf34-1d64-4c35-8dce-4e21b8294347")[0] == "upload_not_ready"
    failure = False
    try:
        finalize(length=5242881, suppress_error=True)
    except subprocess.CalledProcessError:
        failure = True
    rolled_back = failure and query(
        "SELECT (SELECT count(*) FROM quest_submissions) || ':' || (SELECT count(*) FROM evidence_jobs) "
        f"|| ':' || (SELECT state FROM capture_sessions WHERE capture_session_id = '{session}'::uuid)"
    ) == "0:0:open"

    with ThreadPoolExecutor(2) as pool:
        results = list(pool.map(lambda _: finalize(), range(2)))
    assert sorted(row[0] for row in results) == ["accepted", "replay"], results
    accepted = next(row for row in results if row[0] == "accepted")
    atomic = query(
        "SELECT (SELECT count(*) FROM quest_submissions) || ':' || (SELECT count(*) FROM evidence_files) "
        "|| ':' || (SELECT count(*) FROM evidence_jobs) || ':' || (SELECT count(*) FROM quest_events) "
        f"|| ':' || (SELECT state FROM quest_issues WHERE issue_id = '{issue}'::uuid)"
    ) == "1:1:1:1:in_review"

    query(
        "UPDATE quest_issues SET started_at = clock_timestamp() - INTERVAL '5 seconds',"
        " deadline_at = clock_timestamp() - INTERVAL '1 second'"
        f" WHERE issue_id = '{issue}'::uuid"
    )
    assert finalize(digest="changed")[0] == "idempotency_conflict"
    replay = finalize() == ["replay", *accepted[1:]]

    # A fresh request receives the server's late decision even with an uploaded object.
    late = finalize(request="late")[0] == "deadline_passed"
    return {
        **verify_review_and_reward(query, accepted[1]),
        "EVIDENCE-ACCESS": access,
        "EVIDENCE-ATOMIC": atomic,
        "EVIDENCE-ROLLBACK": rolled_back,
        "EVIDENCE-LATE-REPLAY": replay and late,
    }


def verify_review_and_reward(query, submission):
    def review(who, key):
        return query(
            f"SELECT outcome || ':' || coalesce(review_id::text, '') FROM review_evidence("
            f"md5('{who}')::uuid, '{submission}'::uuid, 2, 'approved', '사진 조건 확인', '{key}');"
        )

    query("INSERT INTO account_roles VALUES (md5('visitor')::uuid, 'quest_reviewer')")
    roles = review("outsider", "closed") == "forbidden:" and review("visitor", "first") == "inspection_required:"

    job, first_token = query("SELECT job_id || ':' || lease_token FROM take_evidence_job()").split(":")
    query("UPDATE evidence_jobs SET lease_until = clock_timestamp() - INTERVAL '1 second'")
    acquired_again = query("SELECT job_id || ':' || lease_token FROM take_evidence_job()").split(":")
    new_token = acquired_again[1]
    blocked = query(f"SELECT finish_evidence_job('{job}', '{first_token}', 'ready', 'prior')") == "f"
    blocked = blocked and new_token != first_token and acquired_again[0] == job
    assert query(f"SELECT finish_evidence_job('{job}', '{new_token}', 'ready', 'current')") == "t"

    result = review("visitor", "first")
    roles = roles and result.startswith("reviewed:") and review("visitor", "first") == result.replace("reviewed:", "replay:")
    roles = roles and review("visitor", "other") == "state_changed:"
    award = query("SELECT award_id FROM test_reward_awards")

    def claim(who):
        return query(f"SELECT outcome FROM claim_test_reward(md5('{who}')::uuid, '{award}');")

    with ThreadPoolExecutor(2) as pool:
        claims = list(pool.map(claim, ["player", "player"]))
    return {
        "EVIDENCE-LEASE": blocked,
        "EVIDENCE-REVIEW": roles,
        "REWARD-ONCE": sorted(claims) == ["claimed", "replay"]
            and query("SELECT count(*) FROM test_reward_claims;") == "1" and claim("visitor") == "not_found",
    }


def verify_resubmission(query, issue):
    query("INSERT INTO account_roles VALUES (md5('outsider')::uuid, 'quest_reviewer')")

    def submit(number):
        session, key = query(f"""
            SELECT session_id || ':' || upload_object
            FROM open_capture(md5('visitor')::uuid, '{issue}', 'session-{number}')
        """).split(":")
        return query(f"""
            SELECT receipt_id FROM finalize_evidence(md5('visitor')::uuid, '{issue}', '{session}',
              'submit-{number}', sha256('attempt-{number}'::bytea), '{key}', 'v1',
              sha256('fixture image'::bytea), 12, 'image/jpeg')
        """)

    def inspect(submission, inspection_state):
        job, lease, leased_submission = query(
            "SELECT job_id || ':' || leased.lease_token || ':' || job.submission_id "
            "FROM take_evidence_job() leased JOIN evidence_jobs job USING (job_id)"
        ).split(":")
        assert leased_submission == submission
        preview = "'fixture-preview'" if inspection_state == "ready" else "NULL"
        assert query(f"SELECT finish_evidence_job('{job}', '{lease}', '{inspection_state}', {preview})") == "t"

    def review(submission, version, decision):
        return query(f"""
            SELECT outcome FROM review_evidence(md5('outsider')::uuid, '{submission}', {version},
              '{decision}', '시험 판정', '{decision}')
        """)

    first = submit(1)
    inspect(first, 'ready')
    assert review(first, 2, 'needs_resubmission') == "reviewed"
    assert query(f"SELECT state FROM quest_issues WHERE issue_id = '{issue}'") == "needs_resubmission"
    second = submit(2)
    inspect(second, 'bad_file')
    assert review(second, 4, 'approved') == "inspection_required"
    assert review(second, 4, 'failed') == "reviewed"
    assert query(f"""
        SELECT string_agg(attempt_no || ':' || status, ',' ORDER BY attempt_no)
        FROM quest_submissions WHERE issue_id = '{issue}'
    """) == "1:needs_resubmission,2:failed"
    assert query(f"SELECT count(*) FROM test_reward_awards WHERE issue_id = '{issue}'") == "0"


def verify_queue_progress(query):
    exhausted, available = query("""
        SELECT job_id FROM evidence_jobs WHERE state = 'done' ORDER BY job_id LIMIT 2
    """).splitlines()
    query(f"""
        UPDATE evidence_jobs SET state = 'leased', attempt = 4,
          scheduled_at = clock_timestamp() - INTERVAL '2 minutes',
          lease_until = clock_timestamp() - INTERVAL '1 second', lease_token = gen_random_uuid()
        WHERE job_id = '{exhausted}';
        UPDATE evidence_jobs SET state = 'queued', attempt = 0,
          scheduled_at = clock_timestamp() - INTERVAL '1 minute'
        WHERE job_id = '{available}';
    """)
    assert query("SELECT job_id FROM take_evidence_job()") == available, (
        "An exhausted lease stopped a later eligible job from being taken"
    )
    assert query(f"""
        SELECT state = 'failed' AND attempt = 4 AND error_code = 'attempt_limit'
          AND lease_token IS NULL AND lease_until IS NULL
        FROM evidence_jobs WHERE job_id = '{exhausted}'
    """) == "t"
    assert query(f"""
        SELECT state = 'leased' AND attempt = 1 AND lease_token IS NOT NULL
        FROM evidence_jobs WHERE job_id = '{available}'
    """) == "t"


def create_inspection_fixture(query, account, *, program='season one', run='morning', photo='fixture photo', image=None):
    actor = f"md5('{account}')::uuid"
    query(f"""
        INSERT INTO accounts VALUES ({actor});
        INSERT INTO program_participations (program_id, account_id) VALUES (md5('{program}')::uuid, {actor});
    """)
    outcome, issue = query(f"""
        SELECT outcome, coalesce(issue_id::text, '') FROM issue_next_quest({actor}, md5('{run}')::uuid, 'start')
    """).split("|")
    assert outcome == "issued" and issue, f"Could not issue fixture for {account} in {run}: {outcome}"
    session, key = query(f"SELECT session_id, upload_object FROM open_capture({actor}, '{issue}', 'capture')").split("|")
    if image is None:
        object_version, digest, size, media = "'v1'", f"sha256('{photo}'::bytea)", 10, "image/jpeg"
    else:
        digest = f"sha256(decode('{image.hex()}', 'hex'))"
        object_version, size = f"encode({digest}, 'hex')", len(image)
        media = "image/png" if image.startswith(b"\x89PNG\r\n\x1a\n") else "image/jpeg"
    receipt = query(f"""
        SELECT receipt_id FROM finalize_evidence({actor}, '{issue}', '{session}', 'submit',
          sha256('fixture'::bytea), '{key}', {object_version}, {digest}, {size}, '{media}')
    """)
    job = query(f"SELECT job_id FROM evidence_jobs WHERE submission_id = '{receipt}'")
    return issue, receipt, job


def exhaust_inspection(query, job, mode):
    for attempt in range(1, 5):
        leased, token = query("SELECT job_id, lease_token FROM take_evidence_job()").split("|")
        assert leased == job and query(f"SELECT attempt FROM evidence_jobs WHERE job_id = '{job}'") == str(attempt)
        if mode == "lease":
            query(f"UPDATE evidence_jobs SET lease_until = clock_timestamp() - INTERVAL '1 second' WHERE job_id = '{job}'")
        else:
            assert query(f"SELECT finish_evidence_job('{job}', '{token}', 'retry', NULL)") == "t"
            if attempt < 4:
                query(f"UPDATE evidence_jobs SET scheduled_at = clock_timestamp() WHERE job_id = '{job}'")
        if attempt < 4:
            assert query(f"""
                SELECT inspection_state FROM evidence_files JOIN evidence_jobs USING (submission_id)
                WHERE job_id = '{job}'
            """) == "queued"
    if mode == "lease":
        assert query("SELECT count(*) FROM take_evidence_job()") == "0"
        assert query(f"SELECT finish_evidence_job('{job}', '{token}', 'ready', 'stale-preview')") == "f"


def verify_inspection_exhaustion(query):
    for mode, error_code in (("lease", "attempt_limit"), ("io", "retryable_io")):
        account = f"fixture-exhausted-{mode}"
        issue, receipt, job = create_inspection_fixture(query, account)
        exhaust_inspection(query, job, mode)
        assert query(f"""
            SELECT job.state, job.error_code, file.inspection_state, file.preview_version IS NULL
            FROM evidence_jobs job JOIN evidence_files file USING (submission_id)
            WHERE job.job_id = '{job}'
        """) == f"failed|{error_code}|inspection_failed|t"

        def review(decision):
            return query(f"""
                SELECT outcome FROM review_evidence(md5('outsider')::uuid, '{receipt}', 2,
                  '{decision}', '검사 재시도 소진', '{decision}')
            """)

        assert review("approved") == "inspection_required"
        if mode == "lease":
            assert review("needs_resubmission") == "reviewed"
            assert query(f"SELECT outcome FROM open_capture(md5('{account}')::uuid, '{issue}', 'new-capture')") == "issued"
        else:
            query(f"""
                UPDATE quest_issues SET started_at = clock_timestamp() - INTERVAL '2 minutes',
                  deadline_at = clock_timestamp() - INTERVAL '1 second' WHERE issue_id = '{issue}'
            """)
            assert review("needs_resubmission") == "deadline_passed"
            assert review("failed") == "reviewed"
        assert query(f"SELECT count(*) FROM test_reward_awards WHERE issue_id = '{issue}'") == "0"


def verify_offer_acceptance(query):
    query("""
        INSERT INTO accounts SELECT md5(name)::uuid FROM unnest(ARRAY['offer-a', 'offer-b']) name;
        INSERT INTO program_participations (program_id, account_id)
        SELECT md5('season one')::uuid, md5(name)::uuid FROM unnest(ARRAY['offer-a', 'offer-b']) name;
        INSERT INTO place_sources (source_id, provider, reuse_scope)
        VALUES (md5('offer-source')::uuid, 'fixture', 'test');
        INSERT INTO place_items (item_id, place_id, name)
        VALUES (md5('offer-item')::uuid, md5('market')::uuid, 'fixture');
        INSERT INTO place_observations (
          observation_id, place_id, place_version_id, item_id, source_id, value_krw, unit, observed_at, valid_until
        ) VALUES (
          md5('offer-observation')::uuid, md5('market')::uuid, md5('market v1')::uuid,
          md5('offer-item')::uuid, md5('offer-source')::uuid,
          1000, '1개', clock_timestamp() - INTERVAL '1 day', clock_timestamp() + INTERVAL '1 day'
        );
        UPDATE quest_definitions SET item_id = md5('offer-item')::uuid, observation_id = md5('offer-observation')::uuid
        WHERE definition_id = md5('definition market')::uuid;
    """)
    def offer(actor):
        return query(f"""
            BEGIN READ ONLY;
            SELECT encode(offer_digest, 'hex') FROM quest_offer_for_run(md5('{actor}')::uuid, md5('other')::uuid);
            ROLLBACK;
        """)

    def accept(actor, key, digest):
        return query(f"""
            SELECT outcome || ':' || coalesce(issue_id::text, '')
            FROM issue_next_quest(md5('{actor}')::uuid, md5('other')::uuid, '{key}', decode('{digest}', 'hex'))
        """)

    proposal = offer("offer-a")
    assert len(proposal) == 64 and offer("offer-b") == proposal
    before = query("SELECT count(*) FROM quest_issues")
    query("UPDATE place_items SET active = false WHERE item_id = md5('offer-item')::uuid")
    assert offer("offer-a") == ""
    assert accept("offer-a", "inactive", proposal) == "offer_changed:"
    query("UPDATE place_items SET active = true WHERE item_id = md5('offer-item')::uuid")
    query("UPDATE place_observations SET value_krw = 1200 WHERE observation_id = md5('offer-observation')::uuid")
    assert accept("offer-a", "old-price", proposal) == "offer_changed:"
    assert query("SELECT count(*) FROM quest_issues") == before

    latest = offer("offer-a")
    assert latest != proposal and offer("offer-b") == latest
    with ThreadPoolExecutor(2) as pool:
        results = list(pool.map(lambda key: accept("offer-a", key, latest), ("concurrent-a", "concurrent-b")))
    assert sorted(result.split(":")[0] for result in results) == ["issued", "open"]
    issue = results[0].split(":")[1]
    assert results[1].endswith(issue)
    assert accept("offer-a", "concurrent-a", latest) == "replay:" + issue
    assert accept("offer-a", "concurrent-a", proposal) == "idempotency_conflict:"
    assert accept("offer-b", "concurrent-a", latest).startswith("issued:")
    return query(f"SELECT deadline_at - started_at FROM quest_issues WHERE issue_id = '{issue}'") == "00:05:00"


# SIGINT, SIGTERM (a parent's time limit) and SIGHUP end the run through the same cleanup as a normal end: the database this run
# started is stopped before its folder goes. Before, only `finally` cleaned up and a SIGTERM left PostgreSQL running (2026-12-13 audit
# C02). A database that does not stop keeps its folder, and its PID and path are printed. SIGKILL skips all of this: verify-tree.mjs
# stops what is left in its own folder.
STOP_SIGNALS = (signal.SIGINT, signal.SIGTERM, signal.SIGHUP)


def _stop_on_signal(number, _frame):
    raise SystemExit(128 + number)


def stop_database(data, env):
    """Stops the server of this data folder. True when none runs there afterwards."""
    control = ["pg_ctl", "-D", str(data)]
    for mode in ("fast", "immediate"):
        if not (data / "postmaster.pid").exists():
            return True
        try:
            subprocess.run([*control, "-m", mode, "-w", "-t", "20", "stop"], env=env, capture_output=True, timeout=30)
        except subprocess.TimeoutExpired:
            pass
    return subprocess.run([*control, "status"], env=env, capture_output=True, timeout=10).returncode in (3, 4)


def remove_orphan_segments():
    """Removes this user's SysV shared memory segments that nothing is attached to and whose creator has ended: what a PostgreSQL
    killed with SIGKILL leaves behind. This Mac allows 32 segments (kern.sysv.shmmni); on 2026-12-13 22 such segments made initdb
    fail with shmget. A running server's segments have its processes attached, and their creator is alive. Inside the candidate
    sandbox ipcs cannot run; verify-tree.mjs removes them there before the check. Returns how many it removed."""
    try:
        listed = subprocess.run(["ipcs", "-m", "-o", "-p"], capture_output=True, text=True, timeout=10).stdout
    except (OSError, subprocess.SubprocessError):
        return 0
    removed, user = 0, os.environ.get("USER") or __import__("pwd").getpwuid(os.getuid()).pw_name
    for line in listed.splitlines():
        fields = line.split()
        if len(fields) != 9 or fields[0] != "m" or fields[4] != user or fields[6] != "0":
            continue
        try:
            os.kill(int(fields[7]), 0)
            continue  # the creator still runs
        except ProcessLookupError:
            pass
        except PermissionError:
            continue
        if subprocess.run(["ipcrm", "-m", fields[1]], capture_output=True, timeout=10).returncode == 0:
            removed += 1
    return removed


@contextmanager
def disposable_database(trace_sql=False, trace_locks=False, major=PG_MAJOR):
    env = with_postgres(ENV, major)
    parent = os.environ.get("LOCATIONQUEST_TEST_DB_ROOT")
    # Signal handlers belong to the main thread; a database opened on another thread is stopped by its own `finally`.
    main = threading.current_thread() is threading.main_thread()
    previous = {number: signal.signal(number, _stop_on_signal) for number in STOP_SIGNALS} if main else {}
    root = Path(tempfile.mkdtemp(prefix="lq-db-", dir=parent))
    # macOS limits the Unix socket path to 103 bytes.
    socket = root if len(os.fsencode(root / ".s.PGSQL.5432")) < 103 else Path("/tmp") / root.name
    linked = socket != root
    data = root / "pg"
    options = f"-h '' -k {socket} -c unix_socket_permissions=0700"
    try:
        if linked:
            socket.symlink_to(root, target_is_directory=True)
        remove_orphan_segments()
        # verify-tree.mjs leaves a clone of an initdb'd cluster for the PostgreSQL it runs on: moving it in replaces initdb, which took
        # 10 of the hook's seconds at load 37 (2026-12-13). Only the first database of a run takes it.
        template = Path(parent or "/nonexistent") / "template-pg"
        if major == PG_MAJOR and template.is_dir():
            template.rename(data)
        else:
            subprocess.run(["initdb", "-D", str(data), "-A", "trust", "--no-locale", "-E", "UTF8"],
                           env=env, check=True, capture_output=True, timeout=30)
        with (data / "postgresql.conf").open("a") as config:
            # Dynamic shared memory in files of the data folder, removed with it. In the candidate sandbox initdb picks SysV segments
            # (POSIX shared memory is not allowed there), and those outlive a killed server.
            config.write("\ndynamic_shared_memory_type = mmap\n")
        if trace_sql or trace_locks:
            with (data / "postgresql.conf").open("a") as config:
                config.write("\nlog_line_prefix = '[%a] '\n")
                if trace_sql:
                    config.write("log_statement = 'all'\n")
                if trace_locks:
                    config.write("log_lock_waits = on\ndeadlock_timeout = '1ms'\n")
        subprocess.run(["pg_ctl", "-D", str(data), "-l", str(root / "pg.log"), "-o", options, "-w", "start"],
                       env=env, check=True, capture_output=True, timeout=25)
        yield socket
    finally:
        # A second signal does not cut the stop short.
        for number in previous:
            signal.signal(number, signal.SIG_IGN)
        stopped, pid = False, "?"
        try:
            stopped = stop_database(data, env)
            if linked:
                socket.unlink(missing_ok=True)
            if stopped:
                shutil.rmtree(root, ignore_errors=True)
            else:
                pid = (data / "postmaster.pid").read_text().split("\n", 1)[0] if (data / "postmaster.pid").exists() else pid
                print(f"검사 DB를 끄지 못해 폴더를 남깁니다: PID {pid}, 데이터 {data}", file=sys.stderr)
        finally:
            for number, handler in previous.items():
                signal.signal(number, handler)
        if not stopped:
            raise RuntimeError(f"검사 DB(PID {pid}, {data})가 꺼지지 않았습니다")


if __name__ == "__main__":
    with disposable_database() as socket:
        run_checks(socket)
