"""Observe two real worker processes against one disposable PostgreSQL queue."""
import hashlib
import json
from pathlib import Path
import subprocess
import time

ROOT = Path(__file__).resolve().parent.parent
EXPECTED_READY = {"ready": 1, "bad_file": 0, "retry": 0, "stale": 0}
EXPECTED_STALE = {"ready": 0, "bad_file": 0, "retry": 0, "stale": 1}


def check_worker_recovery(query, writes, guarded_node, env, create_fixture):
    storage = Path(env["LOCATIONQUEST_LOCAL_FILES"])
    image = (storage.parent / "evidence-fixtures" / "rotated").read_bytes()
    command = [*guarded_node, "scripts/process-evidence-jobs.mjs"]
    fixture_command = [*guarded_node, "--require", "./verification/evidence-finish-fixture.cjs", command[-1]]

    def seed(name):
        _, submission, job = create_fixture(query, "web-worker-" + name, image=image)
        key = query(f"SELECT object_key FROM evidence_files WHERE submission_id = '{submission}'")
        (storage / key).write_bytes(image)
        return submission, job, key

    def preview_for(key):
        files = list((storage / "previews").glob(key + ".*"))
        assert len(files) == 1 and not list((storage / "previews").glob(".preview-*"))
        data = files[0].read_bytes()
        digest = hashlib.sha256(data).hexdigest()
        assert files[0].name == key + "." + digest and data.startswith(b"\xff\xd8\xff")
        return files[0].stat().st_ino, digest

    def expire_lease(job):
        assert query(f"SELECT state FROM evidence_jobs WHERE job_id = '{job}'") == "leased"
        query(f"UPDATE evidence_jobs SET lease_until = clock_timestamp() - interval '1 millisecond' WHERE job_id = '{job}'")

    def assert_ready(submission, job, key, original):
        assert preview_for(key) == original
        assert query(f"SELECT state, attempt, lease_token IS NULL FROM evidence_jobs WHERE job_id = '{job}'") == "done|2|t"
        assert query(f"SELECT inspection_state, preview_version FROM evidence_files WHERE submission_id = '{submission}'") == "ready|" + original[1]

    def fixture_env(signal, mode):
        return {**env, "LQ_TEST_EVIDENCE_FINISH_SIGNAL": str(signal), "LQ_TEST_EVIDENCE_FINISH_MODE": mode}

    def next_worker():
        result = subprocess.check_output(command, cwd=ROOT, env=env, text=True, timeout=12)
        assert json.loads(result) == EXPECTED_READY, result

    submission, job, key = seed("disconnect")
    signal = storage.parent / "worker-disconnect"
    interrupted = subprocess.run(fixture_command, cwd=ROOT, env=fixture_env(signal, "disconnect"),
                                 text=True, capture_output=True, timeout=12)
    assert interrupted.returncode != 0 and signal.is_file() and "Synthetic connection failure" in interrupted.stderr
    original = preview_for(key)
    assert query(f"SELECT inspection_state FROM evidence_files WHERE submission_id = '{submission}'") == "queued"
    expire_lease(job)
    next_worker()
    assert_ready(submission, job, key, original)

    submission, job, key = seed("stale")
    signal = storage.parent / "worker-stale"
    first = subprocess.Popen(fixture_command, cwd=ROOT, env=fixture_env(signal, "pause"), text=True,
                             stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    try:
        deadline = time.monotonic() + 6
        while not signal.is_file() and first.poll() is None and time.monotonic() < deadline:
            time.sleep(0.02)
        assert signal.is_file() and first.poll() is None, "First worker did not reach completion with a lease"
        original = preview_for(key)
        expire_lease(job)
        next_worker()
        before = writes()
        signal.with_suffix(".resume").touch()
        stdout, stderr = first.communicate(timeout=10)
        assert first.returncode == 0 and json.loads(stdout) == EXPECTED_STALE, (stdout, stderr)
        assert writes() == before
        assert_ready(submission, job, key, original)
    finally:
        if first.poll() is None:
            first.kill()
            first.communicate(timeout=4)
    print("미리보기 저장 뒤 응답 중단과 두 검사기의 임대 교차를 재현했습니다. 미리보기 파일은 각 한 개였고 이전 토큰의 DB 쓰기는 0건이었습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
