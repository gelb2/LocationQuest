"""Scheduled job runs and inspection retries as OPERATOR-SECURITY-CANON.md#예약-작업-기록 describes them: every run of the hourly
photo job is recorded with its counts, one run at a time, a run stopped midway is closed, and a photo reviewer sends a photo whose
inspection used up its tries back to the queue once."""
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import subprocess

from check_runtime_roles import WORKER_ROLE

ROOT = Path(__file__).resolve().parent.parent
# What /api/jobs/evidence runs, with the photo worker's own database login.
RUN = """
import pg from 'pg';
import { runEvidenceJob } from './src/features/inspect-evidence/server/process-evidence.mjs';
import { evidenceStore } from './src/shared/server/evidence-store.mjs';
const pool = new pg.Pool({ connectionString: process.env.LOCATIONQUEST_EVIDENCE_DATABASE_URL, max: 4 });
try {
  console.log(JSON.stringify(await runEvidenceJob(pool, evidenceStore(), process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) ?? null)));
} catch (error) {
  console.log(JSON.stringify({ error: error.code ?? error.name }));
} finally {
  await pool.end();
}
"""


def check_job_runs(request, query, origin, cookie, fixture_id, create_inspection_fixture, node, worker_env, psql, pg_env, web_role):
    player = fixture_id("player")
    # Roles left by earlier checks are set aside and given back at the end.
    held = query(f"DELETE FROM account_roles WHERE account_id = '{player}' RETURNING role").split()

    def run(**extra):
        return json.loads(subprocess.check_output([*node, "--input-type=module", "-e", RUN], cwd=ROOT, env={**worker_env, **extra},
                                                  text=True, timeout=30))

    def last():
        return query("""SELECT status, processed, failed, coalesce(error_code, '-'), coalesce(deployment, '-'), counts ? 'ready'
                        FROM job_runs ORDER BY started_at DESC LIMIT 1""").split("|")

    # A run records itself. Photos left by earlier checks may be tried again, so it may end partial.
    assert run(VERCEL_GIT_COMMIT_SHA="0123456789abcdef")["run"]
    status, _, _, error, deployment, counted = last()
    assert status in ("succeeded", "partial") and error == "-" and deployment == "0123456789ab" and counted == "t", last()
    # The storage cannot read the photo: the run ends partial and the photo is due again.
    _, receipt, job = create_inspection_fixture(query, "job runs photographer", photo="job runs photo")
    assert run()["retry"] >= 1
    status, _, failed, *_ = last()
    assert status == "partial" and int(failed) >= 1, last()
    assert query(f"SELECT state, attempt FROM evidence_jobs WHERE job_id = '{job}'") == "queued|1"
    # Nothing due: the run ends succeeded with nothing failed.
    run()
    assert last()[0] == "succeeded" and last()[2] == "0", last()
    # One run at a time: while another holds its lease, a run does nothing.
    holder = query("SELECT begin_job_run('evidence', 'holder', 60)")
    assert run() == {"skipped": True}
    assert query("SELECT count(*) FROM job_runs WHERE status = 'running'") == "1"
    # A lease that ran out was a run stopped before its end: it is closed as failed and the next run starts.
    query(f"UPDATE job_runs SET lease_until = clock_timestamp() - interval '1 second' WHERE run_id = '{holder}'")
    assert run()["run"]
    assert query(f"SELECT status, error_code, finished_at IS NOT NULL FROM job_runs WHERE run_id = '{holder}'") == "failed|lease_expired|t"
    # An error ends the run as failed with its code only.
    query(f"REVOKE EXECUTE ON FUNCTION take_evidence_job() FROM {WORKER_ROLE}")
    try:
        assert run() == {"error": "42501"}
    finally:
        query(f"GRANT EXECUTE ON FUNCTION take_evidence_job() TO {WORKER_ROLE}")
    assert last()[0] == "failed" and last()[3] == "42501", last()
    assert query("SELECT count(*) FROM job_runs WHERE status = 'running'") == "0"

    # Four tries used up: the photo waits for an operator with the inspection failed.
    query(f"""UPDATE evidence_jobs SET state = 'failed', attempt = 4, error_code = 'attempt_limit', lease_until = NULL, lease_token = NULL
              WHERE job_id = '{job}'""")
    assert query(f"SELECT inspection_state FROM evidence_files WHERE submission_id = '{receipt}'") == "inspection_failed"
    path = f"/api/admin/submissions/{receipt}/inspection"

    def retry(key, site=origin):
        status, _, body = request("POST", path, Origin=site, Cookie=cookie, **{"Idempotency-Key": key})
        return status, json.loads(body)

    assert retry("job-retry-a")[0] == 403
    assert request("GET", "/admin/jobs", Cookie=cookie)[0] == 404
    query(f"INSERT INTO account_roles VALUES ('{player}', 'quest_reviewer')")
    try:
        assert retry("job-retry-a", site="http://outside.invalid")[0] == 403
        html = request("GET", "/admin/jobs", Cookie=cookie)[2]
        assert "재시도 한도를 넘긴 사진 검사" in html and "다시 검사" in html and f'href="/admin/submissions/{receipt}"' in html
        assert "끝을 기록하지 못함" in html and "실패 (42501)" in html and "0123456789ab" in html
        assert "다시 검사</button>" in request("GET", f"/admin/submissions/{receipt}", Cookie=cookie)[2]
        # Two requests at once: the photo goes back once. The same key again gives the same answer.
        with ThreadPoolExecutor(2) as pool:
            first, second = pool.map(retry, ["job-retry-a", "job-retry-b"])
        assert sorted([first[0], second[0]]) == [200, 409], (first, second)
        winner = "job-retry-a" if first[0] == 200 else "job-retry-b"
        assert retry(winner) == (200, {"outcome": "replay"})
        # Back in the queue with four new tries. The app may already be inspecting it when the photo worker is configured.
        assert query(f"""SELECT job.state IN ('queued', 'leased') AND job.attempt < 4, file.inspection_state, (SELECT count(*) FROM evidence_job_retries retry
                           WHERE retry.job_id = job.job_id AND retry.actor_id = '{player}' AND retry.request_key = '{winner}')
                         FROM evidence_jobs job JOIN evidence_files file USING (submission_id) WHERE job.job_id = '{job}'""") == "t|queued|1"
        assert "재시도 한도를 넘긴 사진이 없습니다." in request("GET", "/admin/jobs", Cookie=cookie)[2]
        # A super administrator sees the runs and cannot send photos back.
        query(f"""UPDATE evidence_jobs SET state = 'failed', attempt = 4, lease_until = NULL, lease_token = NULL WHERE job_id = '{job}';
                  DELETE FROM account_roles WHERE account_id = '{player}' AND role = 'quest_reviewer';
                  INSERT INTO account_roles VALUES ('{player}', 'super_admin')""")
        html = request("GET", "/admin/jobs", Cookie=cookie)[2]
        assert "최근 실행" in html and "다시 검사</button>" not in html and "사진 심사자가" in html
        assert retry("job-retry-c")[0] == 403
        for statement in ("UPDATE job_runs SET status = 'failed'", "DELETE FROM job_runs",
                          "INSERT INTO evidence_job_retries SELECT * FROM evidence_job_retries LIMIT 0", "SELECT begin_job_run('evidence', NULL, 60)"):
            denied = subprocess.run([*psql, "-U", web_role, "-c", statement], env=pg_env, text=True, capture_output=True)
            assert denied.returncode != 0 and "permission denied" in denied.stderr, (statement, denied.stderr)
    finally:
        query(f"DELETE FROM account_roles WHERE account_id = '{player}' AND role IN ('quest_reviewer', 'super_admin')")
        query("".join(f"INSERT INTO account_roles VALUES ('{player}', '{role}');" for role in held))
    print("예약 작업 기록: 실행마다 시작·끝·건수·배포 판본, 읽지 못한 사진의 일부 실패, 리스 중 두 번째 실행 건너뜀, 끝나지 않은 실행의 실패 처리, "
          "DB 오류 코드 기록을 확인했습니다. 재시도 한도를 넘긴 사진은 사진 심사자가 동시 2건 중 1건만 대기열로 되돌렸고 같은 키는 같은 결과였습니다.")
