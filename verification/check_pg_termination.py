"""A check run stopped from outside leaves no PostgreSQL behind (2026-12-13 audit C02). A disposable database's owner that gets SIGTERM,
SIGINT or a parent's time limit (spawnSync's SIGTERM, as verify-tree.mjs runs the database check) stops its server and removes its folder.
An owner killed with SIGKILL cleans nothing; the parent's stopOwnedDatabases stops that server by its data path.
정본: [검사 DB 정리](../INFRASTRUCTURE-MIGRATION-CANON.md#검사-db-정리)"""
import json
import os
from pathlib import Path
import select
import shutil
import signal
import subprocess
import sys
import tempfile
import time

ROOT = Path(__file__).resolve().parent.parent
OWNER = """
import runpy, sys, time
sys.path.insert(0, 'verification')
with runpy.run_path('verification/check-postgres.py')['disposable_database']() as socket:
    print(socket, flush=True)
    time.sleep(120)
"""

STOP = "import { stopOwnedDatabases } from './verification/native-postgres.mjs'; console.log(JSON.stringify(stopOwnedDatabases(process.argv[1])))"


def alive(pid):
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    return True


def started(owned, child):
    """The server's PID, read from the data folder the owner made."""
    if not select.select([child.stdout], [], [], 40)[0]:
        raise AssertionError("the database did not start")
    socket = Path(child.stdout.readline().strip())
    assert socket.resolve().is_relative_to(owned.resolve()), socket
    return int((socket / "pg/postmaster.pid").read_text().split("\n", 1)[0])


def gone(pid):
    for _ in range(100):
        if not alive(pid):
            return True
        time.sleep(0.1)
    return False


def check_pg_termination():
    owned = Path(tempfile.mkdtemp(prefix="lq-pg-stop-", dir="/private/tmp"))
    env = {**os.environ, "LOCATIONQUEST_TEST_DB_ROOT": str(owned), "PYTHONDONTWRITEBYTECODE": "1"}
    seen = []
    try:
        for sent in (signal.SIGTERM, signal.SIGINT, signal.SIGKILL):
            child = subprocess.Popen([sys.executable, "-c", OWNER], cwd=ROOT, env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
            server = started(owned, child)
            child.send_signal(sent)
            code = child.wait(timeout=60)
            if sent == signal.SIGKILL:
                # Nothing ran in the owner: the server and its folder are still there until the parent stops them.
                assert alive(server) and list(owned.glob("lq-db-*/pg/postmaster.pid")), "SIGKILL left nothing to clean"
                left = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", STOP, str(owned)], cwd=ROOT, text=True, timeout=90))
                assert left == [] and gone(server), left
                for folder in owned.glob("lq-db-*"):
                    shutil.rmtree(folder)
            else:
                assert code == 128 + sent, (sent, code, child.stderr.read()[-500:])
                assert gone(server), f"PostgreSQL {server} still runs after {sent.name}"
            assert not list(owned.iterdir()), list(owned.iterdir())
            seen.append(f"{sent.name} {code}")

        # A parent's time limit, as verify-tree.mjs runs check-postgres.py: spawnSync sends SIGTERM and waits for the owner to end.
        limited = subprocess.run(["node", "-e", """
            const { spawnSync } = require('node:child_process');
            const result = spawnSync(process.argv[1], ['-c', process.argv[2]], { cwd: process.argv[3], timeout: 15000, encoding: 'utf8' });
            console.log(JSON.stringify({ signal: result.signal, status: result.status, out: result.stdout }));
        """, sys.executable, OWNER, str(ROOT)], env=env, capture_output=True, text=True, timeout=120)
        result = json.loads(limited.stdout)
        assert result["out"].strip(), limited.stderr
        assert result["status"] == 128 + signal.SIGTERM, result
        assert not list(owned.iterdir()), "the time limit left the database folder"
        seen.append(f"time limit {result['status']}")
    finally:
        # The folder goes only when no server of it runs: a server whose data folder was removed can no longer be stopped by its path.
        stop = subprocess.run(["node", "--input-type=module", "-e", STOP, str(owned)], cwd=ROOT, capture_output=True, text=True, timeout=90)
        if stop.returncode == 0 and json.loads(stop.stdout) == []:
            shutil.rmtree(owned, ignore_errors=True)
        else:
            print(f"검사 DB를 끄지 못해 {owned}를 남깁니다: {stop.stdout or stop.stderr}", file=sys.stderr)
    print("검사 DB 종료: SIGTERM·SIGINT·시간 초과로 끝난 검사는 자기 PostgreSQL을 끄고 폴더를 지웠고, SIGKILL로 남은 서버는 부모가 데이터 경로로 껐습니다 ("
          + ", ".join(seen) + ").")


if __name__ == "__main__":
    sys.path.insert(0, str(ROOT / "verification"))
    check_pg_termination()
