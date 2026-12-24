"""A check run stopped from outside leaves no PostgreSQL behind (2026-12-13 audit C02). A disposable database's owner that gets SIGTERM,
SIGINT or a parent's time limit (spawnSync's SIGTERM, as verify-tree.mjs runs the database check) stops its server and removes its folder.
An owner killed with SIGKILL cleans nothing; the parent's stopOwnedDatabases stops that server by its data path. A server killed with
SIGKILL leaves its SysV shared memory segment (2026-12-13: 22 of them filled this Mac's 32 and initdb failed); the next database
removes it before it starts. The commit hook's time limit (verify-tree.mjs, shortened here) leaves no segment and no server.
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


def segments():
    """{id: (attached, creator, key)} of this Mac's SysV shared memory segments."""
    found = {}
    for line in subprocess.run(["ipcs", "-m", "-o", "-p"], capture_output=True, text=True, timeout=10).stdout.splitlines():
        fields = line.split()
        if len(fields) == 9 and fields[0] == "m":
            found[fields[1]] = (int(fields[6]), int(fields[7]), fields[2])
    return found


def homeless():
    """PostgreSQL servers of a check whose data folder is gone: a parent removed the folder without stopping them."""
    listed = subprocess.run(["ps", "-A", "-o", "pid=,command="], capture_output=True, text=True, timeout=10).stdout
    return {int(line.split()[0]) for line in listed.splitlines()
            if "bin/postgres -D /private/tmp/lq-" in line and not Path(line.split(" -D ", 1)[1].split()[0]).exists()}


def orphans():
    return {key for key, (attached, creator, _) in segments().items() if attached == 0 and not alive(creator)}


def gone(pid):
    for _ in range(100):
        if not alive(pid):
            return True
        time.sleep(0.1)
    return False


def taken(others):
    """Segments of `others` (rows of `segments()`) that were removed although the program that made them still runs. Another session's database
    that ends in the meantime takes its own segment with it, a moment before its process is gone. A removed segment that is still attached
    stays in the list under its id, with its key set to 0."""
    now = segments()
    return {key for key, (_, creator, name) in others.items() if (key not in now or now[key][2] != name) and not gone(creator)}


def check_taken(owned, env):
    """Two databases of this check: one ends by itself (allowed), the other loses its segment while it runs (caught)."""
    children = [subprocess.Popen([sys.executable, "-c", OWNER], cwd=ROOT, env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True) for _ in range(2)]
    try:
        ends, stays = [started(owned, child) for child in children]
        others = {key: row for key, row in segments().items() if row[1] in (ends, stays)}
        assert {row[1] for row in others.values()} == {ends, stays}, others
        children[0].terminate(), children[0].wait(timeout=60)
        assert not set(segments()) & {key for key, row in others.items() if row[1] == ends}, "the ended database kept its segment"
        assert not taken(others), "a database that ended by itself was counted as a removed segment"
        robbed = {key for key, row in others.items() if row[1] == stays}
        for key in robbed:
            subprocess.run(["ipcrm", "-m", key], check=True, timeout=10)
        assert alive(stays) and taken(others) == robbed, (robbed, segments())
    finally:
        for child in children:
            if child.poll() is None:
                child.terminate(), child.wait(timeout=60)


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

        # A server killed with SIGKILL: its segment stays with nothing attached; the next database removes it and nothing else.
        child = subprocess.Popen([sys.executable, "-c", OWNER], cwd=ROOT, env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        server = started(owned, child)
        held = {key for key, (_, creator, _) in segments().items() if creator == server}
        others = {key: row for key, row in segments().items() if row[0] and key not in held}
        assert held, "the server holds no SysV segment"
        os.kill(server, signal.SIGKILL)
        assert gone(server)
        for _ in range(50):
            if held <= orphans():
                break
            time.sleep(0.1)
        assert held <= orphans(), (held, segments())
        child.terminate(), child.wait(timeout=60)
        second = subprocess.Popen([sys.executable, "-c", OWNER], cwd=ROOT, env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        started(owned, second)
        assert not held & set(segments()), "the killed server's segment is still there"
        assert not taken(others), "a segment in use was removed"
        second.terminate(), second.wait(timeout=60)
        seen.append(f"server SIGKILL: segments {len(held)} left, removed by the next start")

        check_taken(owned, env)
        assert not list(owned.iterdir()), list(owned.iterdir())
        seen.append("another database's end allowed, a running one's lost segment caught")

        # The commit hook's database check, from a harness laid out as install-git-workflow.py lays it, with a results folder of its own.
        harness, cache = owned / "harness", owned / "db-cache"
        shutil.copytree(ROOT / "verification", harness, ignore=shutil.ignore_patterns("__pycache__"))
        shutil.copy2(ROOT / "lubyanka-oracle.json", harness / "lubyanka-oracle.json")
        head = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()

        def hook(**extra):
            began = time.monotonic()
            result = subprocess.run(["node", str(harness / "verify-tree.mjs"), str(ROOT), "feature", head], cwd=ROOT, capture_output=True,
                                    text=True, env={**os.environ, "LQ_VERIFY_DB_CACHE": str(cache), **extra}, timeout=300)
            return result, time.monotonic() - began

        # The first run checks the database and keeps the passing result; the second, with the same inputs, uses it.
        first, first_took = hook()
        assert first.returncode == 0, first.stderr[-800:]
        assert len(list(cache.glob("*.json"))) == 1 and list(cache.glob("template-*")), list(cache.iterdir())
        again, again_took = hook()
        assert again.returncode == 0 and again_took < first_took, (again.stderr[-500:], first_took, again_took)
        seen.append(f"hook {first_took:.0f}s, again {again_took:.0f}s from the kept result")

        # The hook's time limit on the database check (2 s here): nothing left behind.
        shutil.rmtree(cache)
        before, before_servers = set(segments()), homeless()
        limited, _ = hook(LQ_VERIFY_DB_TIMEOUT_MS="2000")
        assert limited.returncode and "ETIMEDOUT" in limited.stderr, limited.stderr[-500:]
        assert not list(cache.glob("*.json")), "a timed-out check kept a result"
        new_orphans = orphans() - before
        assert not new_orphans, new_orphans
        assert not homeless() - before_servers, "the hook's time limit left a server without its folder"
        shutil.rmtree(harness), shutil.rmtree(cache)
        seen.append("hook time limit: no segment left")
    finally:
        # The folder goes only when no server of it runs: a server whose data folder was removed can no longer be stopped by its path.
        stop = subprocess.run(["node", "--input-type=module", "-e", STOP, str(owned)], cwd=ROOT, capture_output=True, text=True, timeout=90)
        if stop.returncode == 0 and json.loads(stop.stdout) == []:
            shutil.rmtree(owned, ignore_errors=True)
        else:
            print(f"검사 DB를 끄지 못해 {owned}를 남깁니다: {stop.stdout or stop.stderr}", file=sys.stderr)
    print("검사 DB 종료: SIGTERM·SIGINT·시간 초과로 끝난 검사는 자기 PostgreSQL을 끄고 폴더를 지웠고, SIGKILL로 남은 서버는 부모가 데이터 경로로 껐습니다. 강제 종료된 서버의 공유 메모리 조각은 다음 시작이 지웠고, 커밋 훅 시간 초과는 조각을 남기지 않았습니다 ("
          + ", ".join(seen) + ").")


if __name__ == "__main__":
    sys.path.insert(0, str(ROOT / "verification"))
    check_pg_termination()
