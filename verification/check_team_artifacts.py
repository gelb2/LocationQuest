"""Run folders of the team scripts after a success, a failure, Ctrl-C and SIGTERM, the local output limits, and a check browser
that SIGTERM closes. Everything happens in a disposable folder.
정본: [로컬 산출물 보관](../INFRASTRUCTURE-MIGRATION-CANON.md#로컬-산출물-보관) · [검사 브라우저](../INFRASTRUCTURE-MIGRATION-CANON.md#검사-브라우저)"""
import importlib.util
import os
from pathlib import Path
import random
import shutil
import signal
import socket
import subprocess
import sys
from tempfile import TemporaryDirectory
import time
from types import SimpleNamespace
from unittest.mock import patch

ROOT = Path(__file__).resolve().parent.parent
ENV = {key: value for key, value in os.environ.items() if not key.startswith(("GIT_", "LQ_"))}


def check_retention_ports():
    """Check build protection with synthetic lsof output and a shifted team port range."""
    spec = importlib.util.spec_from_file_location("retention", ROOT / ".agents/team/tools/retention.py")
    retention = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(retention)
    roles = {"server": 0, "product": 10, "graphics": 20, "cms": 30, "ads": 40}

    def reason(tree, port, cwd=None, *, ancestor=False):
        first = retention.FIRST_PORT
        scan = ["lsof", "-nP", f"-iTCP:{first}-{first + 41}", "-sTCP:LISTEN", "-Fpn"]
        replies = [SimpleNamespace(stdout=f"p123\nn127.0.0.1:{port}\n")]
        calls = [scan]
        if cwd is not None:
            replies.append(SimpleNamespace(stdout=f"n{cwd}\n"))
            calls.append(["lsof", "-a", "-p", "123", "-d", "cwd", "-Fn"])
        with (patch.object(retention, "used_by_process", return_value=False),
              patch.object(retention, "open_in", return_value=False),
              patch.object(retention, "working_in", return_value=False),
              patch.object(retention, "ancestors", return_value={123} if ancestor else set()),
              patch.object(retention.subprocess, "run", side_effect=replies) as run):
            result = retention.in_use(tree / "public/game-map", 0, 1, tree=tree)
        assert [call.args[0] for call in run.call_args_list] == calls
        return result

    protected = "a process serves from its worktree on a team port"
    assert retention.FIRST_PORT == 43910
    for first in (retention.FIRST_PORT, 47310):
        with patch.object(retention, "FIRST_PORT", first):
            for role, offset in roles.items():
                tree = ROOT / "fixture" / role
                for port in (first + offset, first + offset + 1):
                    assert reason(tree, port) == protected, (role, port)
            server = ROOT / "fixture/server"
            assert reason(server, first + 41, server / "public") == protected
            assert reason(server, first + 41, ROOT / "fixture/server-other") is None
            assert reason(ROOT / "fixture/ads", first + 41, ancestor=True) is None
    print("팀 포트 합성 시험 통과. 기존 네 역할과 광고 역할의 포트, 옮긴 시험 포트, 작업 폴더 안팎을 확인했습니다.")


def free_ports():
    """Reserve one port of a free span covering the shifted team port range."""
    width = 42
    spans = [first for first in range(20000, 49152 - width + 1, width) if first + width - 1 < 43910 or first > 43951]
    for first in random.sample(spans, len(spans)):
        sockets = []
        try:
            for port in range(first, first + width):
                sockets.append(socket.socket())
                sockets[-1].bind(("127.0.0.1", port))
        except OSError:
            continue
        else:
            return first, sockets.pop(15)
        finally:
            for each in sockets:
                each.close()
    raise RuntimeError(f"비어 있는 포트 {width}칸이 없습니다.")


HOOK = """#!/bin/sh
# The branch hooks judge a commit while its ref moves. HOLD stands for a long check, REFUSE for a refusal.
[ "$1" = prepared ] || exit 0
grep -q ' refs/heads/develop$' || exit 0
[ -z "$HOLD" ] || { touch "$HOLD"; sleep 30; }
[ -z "$REFUSE" ]
"""


def check_fast_forward(base):
    """A checkout following develop: a refused or stopped branch check changes nothing, and a stop between the ref and the files
    is finished by the next call. `git pull --ff-only` stopped during the same check leaves the files ahead of the branch."""
    team, hooks = base / "ff-state", base / "ff-hooks"
    hooks.mkdir()
    (hooks / "reference-transaction").write_text(HOOK)
    (hooks / "reference-transaction").chmod(0o755)
    env = {**ENV, "LQ_TEAM_STATE": str(team)}

    def git(where, *args, extra=None):
        return subprocess.run(["git", *args], cwd=where, env={**env, **(extra or {})}, check=True, capture_output=True, text=True,
                              timeout=60).stdout.strip()

    origin, writer = base / "origin.git", base / "writer"
    subprocess.run(["git", "init", "-q", "--bare", "--initial-branch=develop", str(origin)], check=True, env=env)
    subprocess.run(["git", "clone", "-q", str(origin), str(writer)], check=True, env=env, capture_output=True)
    for setting in (("user.name", "fixture"), ("user.email", "fixture@example.invalid"), ("commit.gpgsign", "false")):
        git(writer, "config", *setting)
    (writer / "a.txt").write_text("a0\n")
    (writer / "keep.txt").write_text("keep\n")
    git(writer, "add", "-A"), git(writer, "commit", "-qm", "c0"), git(writer, "push", "-q", "origin", "develop")
    first = git(writer, "rev-parse", "HEAD")
    (writer / "a.txt").write_text("a1\n")
    (writer / "b.txt").write_text("b1\n")
    git(writer, "add", "-A"), git(writer, "commit", "-qm", "c1"), git(writer, "push", "-q", "origin", "develop")
    second = git(writer, "rev-parse", "HEAD")

    def checkout(name):
        where = base / name
        subprocess.run(["git", "clone", "-q", str(origin), str(where)], check=True, env=env, capture_output=True)
        git(where, "reset", "-q", "--hard", first)
        git(where, "config", "core.hooksPath", str(hooks))
        (where / "keep.txt").write_text("my edit\n")  # a local change the commits do not touch
        return where

    def follow(where, extra=None):
        return subprocess.run(["bash", "-c", f". {ROOT / '.agents/team/common.sh'}; fast_forward refs/heads/develop origin/develop"],
                              cwd=where, env={**env, **(extra or {})}, capture_output=True, text=True, timeout=60)

    def stopped(where, command):
        """Runs the command until the branch check starts, then stops it as Ctrl-C stops a foreground job."""
        held = base / "held"
        held.unlink(missing_ok=True)
        process = subprocess.Popen(command, cwd=where, env={**env, "HOLD": str(held)}, start_new_session=True,
                                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(200):
            if held.exists():
                break
            time.sleep(0.05)
        assert held.exists(), command
        os.killpg(process.pid, signal.SIGINT)
        process.wait(timeout=30)

    def state(where):
        return git(where, "rev-parse", "HEAD"), git(where, "status", "--porcelain"), (where / "a.txt").read_text()

    # Before: the pull moved the files and the stop kept the branch where it was.
    pulled = checkout("pulled")
    stopped(pulled, ["git", "pull", "-q", "--ff-only"])
    head, status, a = state(pulled)
    assert head == first and a == "a1\n" and "b.txt" in status, (status, a)
    # The next call moves the branch to the files that went ahead.
    out = follow(pulled)
    assert out.returncode == 0 and state(pulled) == (second, "M keep.txt", "a1\n"), (out.stdout, out.stderr, state(pulled))

    # Now: a stopped or refused check changes nothing; then the move takes the files with the branch and keeps the local edit.
    main = checkout("main")
    git(main, "fetch", "-q")
    stopped(main, ["bash", "-c", f". {ROOT / '.agents/team/common.sh'}; fast_forward refs/heads/develop origin/develop"])
    assert state(main) == (first, "M keep.txt", "a0\n"), state(main)
    out = follow(main, {"REFUSE": "1"})
    assert out.returncode == 1 and state(main) == (first, "M keep.txt", "a0\n") and not list(team.glob("fast-forward*")), out.stderr
    out = follow(main)
    assert out.returncode == 0 and state(main) == (second, "M keep.txt", "a1\n") and (main / "b.txt").exists(), (out.stdout, out.stderr)
    assert not list(team.glob("fast-forward*"))

    # A stop after the branch moved and before its files: the next call finishes the files.
    late = checkout("late")
    git(late, "fetch", "-q")
    team.mkdir(exist_ok=True)
    (team / ("fast-forward" + str(late.resolve()).replace("/", "-"))).write_text(f"{first} {second}\n")
    git(late, "update-ref", "refs/heads/develop", second, first, extra={"GIT_CONFIG_COUNT": "1", "GIT_CONFIG_KEY_0": "core.hooksPath",
                                                                       "GIT_CONFIG_VALUE_0": "/dev/null"})
    assert "M  a.txt" in state(late)[1] and "D  b.txt" in state(late)[1]  # the files lag behind the branch
    out = follow(late)
    assert out.returncode == 0 and state(late) == (second, "M keep.txt", "a1\n") and not list(team.glob("fast-forward*")), out.stderr

    # A local edit to a file develop changed: nothing moves and the edit stays.
    clash = checkout("clash")
    git(clash, "fetch", "-q")
    (clash / "a.txt").write_text("mine\n")
    out = follow(clash)
    assert out.returncode == 1 and git(clash, "rev-parse", "HEAD") == first and (clash / "a.txt").read_text() == "mine\n", out.stdout


def check_team_artifacts(browser=False):
    check_retention_ports()
    first, span = free_ports()
    with span, TemporaryDirectory(prefix="lq-artifacts-") as folder:
        base = Path(folder)
        (base / "follow").mkdir()
        check_fast_forward(base / "follow")
        team, main = base / "state", base / "main"
        env = {**ENV, "LQ_TEAM_STATE": str(team)}

        def git(*args, cwd=main):
            subprocess.run(["git", *args], cwd=cwd, env=env, check=True, capture_output=True, timeout=30)

        def write(path, size=0, age_minutes=0):
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(b"x" * size)
            when = time.time() - age_minutes * 60
            os.utime(path, (when, when))

        main.mkdir()
        git("init", "-q", "--initial-branch=develop")
        for setting in (("user.name", "fixture"), ("user.email", "fixture@example.invalid"), ("commit.gpgsign", "false")):
            git("config", "--local", *setting)
        (main / ".gitignore").write_text("/.next/\n/public/game-map/\n/game-map/dist/\n")
        for path in (".agents/team/common.sh", ".agents/team/tools/retention.py"):
            (main / path).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(ROOT / path, main / path)
        write(main / "src/page.ts", 10)
        git("add", "-A")
        git("commit", "-qm", "start")
        git("worktree", "add", "-q", "-b", "feat/server-1", str(base / "server"))
        server = base / "server"

        # 1. A run keeps its logs as the role's last success or last failure and removes its folder, after Ctrl-C and SIGTERM too.
        script = base / "run.sh"
        script.write_text(f"""HERE={main}/.agents/team; cd {server}; . "$HERE/common.sh"; WT={server}
start_run server
echo "$1" > "$LOG/web"; touch "$TMPDIR/left-behind"
node -e 'require("node:module").enableCompileCache(); require(process.argv[1])' {base}/module.cjs
case "$1" in
  fail) exit 1 ;;
  hold) python3 -c 'import sys, time; time.sleep(60)' "$TMPDIR/browser-profile" > /dev/null 2>&1 & echo $! > {base}/holder; exit 0 ;;
  wait) echo started > {base}/started; while :; do sleep 0.2; done ;;
esac
""")

        (base / "module.cjs").write_text("module.exports = 1;\n")

        def run(argument):
            return subprocess.run(["bash", str(script), argument], env=env, capture_output=True, text=True, timeout=60)

        def runs():
            return sorted(path.name for path in (team / "runs").iterdir()) if (team / "runs").exists() else []

        out = run("ok")
        assert out.returncode == 0 and (team / "log-server/last-success/web").read_text() == "ok\n" and runs() == [], out.stdout + out.stderr
        assert "left in its temporary folder: left-behind\n" in out.stdout and "still running from this run: none" in out.stdout, out.stdout
        # Node's compile cache stays out of the run folder, in one folder the runs share.
        assert any((team / "cache/node-compile-cache").rglob("*")), list(team.rglob("*"))
        out = run("fail")
        assert out.returncode == 1 and (team / "log-server/last-failure/web").read_text() == "fail\n" and runs() == [], out.stdout
        assert (team / "log-server/last-success/web").read_text() == "ok\n"
        # A shell starts a command with `&` deaf to Ctrl-C, and the script could not hear it either.
        heard = "import os, signal, sys; signal.signal(signal.SIGINT, signal.SIG_DFL); os.execvp('bash', ['bash', *sys.argv[1:]])"
        for sent, code in ((signal.SIGINT, 130), (signal.SIGTERM, 143)):
            (base / "started").unlink(missing_ok=True)
            process = subprocess.Popen(["python3", "-c", heard, str(script), "wait"], env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
            try:
                for _ in range(100):
                    if (base / "started").exists():
                        break
                    time.sleep(0.1)
                process.send_signal(sent)
                output = process.communicate(timeout=30)[0]
            finally:
                # The script loops until a signal ends it; a check that failed here left it running for days.
                process.kill()
                process.wait(timeout=30)
            assert process.returncode == code and (team / "log-server/last-failure/web").read_text() == "wait\n" and runs() == [], (sent, output)
        # A process the run started that still runs keeps the run folder; the next limit pass removes it once that process ends.
        out = run("hold")
        holder = int((base / "holder").read_text())
        assert "still running from this run: " + str(holder) in out.stdout and len(runs()) == 1, out.stdout
        os.kill(holder, signal.SIGTERM)
        for _ in range(50):
            try:
                os.kill(holder, 0)
                time.sleep(0.1)
            except ProcessLookupError:
                break

        # 2. Over the limit, what can be built again goes first, oldest first. What changed within the hour, git keeps or the last logs stay.
        write(main / ".next/cache/old", 300_000, 120)
        write(main / ".next/server/page.js", 100_000, 120)
        write(server / ".next/cache/fresh", 400_000)
        write(server / "public/game-map/index.js", 200_000, 120)
        write(main / "game-map/.terrain-cache/source.bin", 900_000, 600)
        write(team / "log-graphics/old.jpg", 300_000, 300)
        write(team / "log-graphics/new.jpg", 300_000)
        write(team / "log-server/last-success/web", 300_000, 300)
        write(team / "cache/node-compile-cache/v22/entry", 400_000)
        # 2026-12-06 the earlier version removed graphics' OpenStreetMap extracts in log-graphics/s3, an hour after each was written,
        # while the job reading them still ran. A folder under log-* with source data or a marker stays whole, and so does one in use.
        old = 300
        write(team / "log-graphics/s3/osm/tile-086.json", 300_000, old)
        write(team / "log-graphics/s3/diag.py", 10_000, old)
        write(team / "log-graphics/s3/look.png", 300_000, old)
        write(team / "log-graphics/marked/.keep-source", 0, old)
        write(team / "log-graphics/marked/cap.png", 300_000, old)
        write(team / "log-graphics/busy/cap.png", 300_000, old)
        write(team / "log-graphics/busy/progress.log", 10)
        write(team / "log-graphics/held/cap.png", 300_000, old)
        write(team / "log-graphics/held/progress.txt", 10, old)
        write(team / "log-graphics/named/cap.png", 300_000, old)
        write(team / "log-graphics/caps/a.jpg", 300_000, old)
        write(team / "log-graphics/caps/run.sh", 10_000, old)
        write(team / "log-product/s1/build", 300_000, old)
        # One process holds a file open without naming the folder, another names the folder in its arguments.
        holding = subprocess.Popen(["python3", "-c", "import os, time; f = open(os.environ['HELD']); print('open', flush=True); time.sleep(120)"],
                                   env={**env, "HELD": str(team / "log-graphics/held/progress.txt")}, stdout=subprocess.PIPE, text=True)
        naming = subprocess.Popen(["python3", "-c", "import time; time.sleep(120)", str(team / "log-graphics/named")])
        try:
            assert holding.stdout.readline().strip() == "open"
            # Team ports moved off 43910-43951: a session's own server there (01:31 2026-12-13, server's app on 43910) kept server/.next.
            out = subprocess.run(["python3", str(main / ".agents/team/tools/retention.py"), str(team), str(main), "--own", str(server),
                                  "--limit-mb", "0.5", "--cache-mb", "0.3", "--first-port", str(first)], env=env, capture_output=True, text=True, timeout=300)
        finally:
            for process in (holding, naming):
                process.terminate()
                process.wait(timeout=30)
        assert out.returncode == 0, out.stderr
        removed = ("main/.next/cache", "server/.next/cache", "state/log-graphics/old.jpg", "state/cache/node-compile-cache",
                   "state/log-graphics/caps/a.jpg", "state/log-product/s1/build")
        stayed = ("server/public/game-map/index.js", "main/game-map/.terrain-cache/source.bin", "main/src/page.ts",
                  "state/log-graphics/new.jpg", "state/log-server/last-success/web", "state/log-graphics/s3/osm/tile-086.json",
                  "state/log-graphics/s3/diag.py", "state/log-graphics/s3/look.png", "state/log-graphics/marked/cap.png",
                  "state/log-graphics/busy/cap.png", "state/log-graphics/held/cap.png", "state/log-graphics/named/cap.png",
                  "state/log-graphics/caps/run.sh")
        gone, kept = [path for path in removed if not (base / path).exists()], [path for path in stayed if (base / path).exists()]
        assert len(gone) == len(removed) and len(kept) == len(stayed) and runs() == [], (gone, kept, runs(), out.stdout)
        assert "still over the limit" in out.stdout and "ended run" in out.stdout, out.stdout
        # Each removal is recorded with its size; reports that were never there are not.
        log = (team / "retention-log").read_text().splitlines()
        logged = {line.split("\t")[2]: int(line.split("\t")[1]) for line in log}
        assert logged[str(team / "log-graphics/caps/a.jpg")] == 300_000 and logged[str(team / "log-product/s1/build")] == 300_000, log
        assert not any("s3" in path or "marked" in path or "held" in path or "named" in path or "busy" in path for path in logged), log
        # A file or folder another process removed in the meantime is passed over.
        spec = importlib.util.spec_from_file_location("retention", main / ".agents/team/tools/retention.py")
        retention = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(retention)
        notes = []
        retention.remove(team / "log-graphics/s3/gone.py", notes, "test", team / "retention-log")
        retention.remove(team / "log-graphics/gone-folder", notes, "test", team / "retention-log")
        assert notes == [] and len((team / "retention-log").read_text().splitlines()) == len(log)
        # A waiting ship's worktree copy is not a report: with it the reports looked over the limit whenever ships waited.
        quiet_team = base / "state-ships"
        # A dead PID does not authorize deleting a retained checkout through its parent.
        retained = quiet_team / "runs/server-20261206-000000-99999999/ship"
        write(retained / "pending.txt", 17, old)
        write(retained / ".local-data/original.json", 21, old)
        write(quiet_team / "log-graphics/old.jpg", 300_000, old)
        write(quiet_team / f"runs/server-20261206-000000-{os.getpid()}/ship/node_modules/big", 2_000_000, old)
        write(quiet_team / f"runs/server-20261206-000000-{os.getpid()}/logs/web", 10, old)
        out = subprocess.run(["python3", str(main / ".agents/team/tools/retention.py"), str(quiet_team), str(main), "--limit-mb", "0.5", "--first-port", str(first)],
                             env=env, capture_output=True, text=True, timeout=300)
        assert (retained / "pending.txt").read_bytes() == b"x" * 17
        assert (retained / ".local-data/original.json").read_bytes() == b"x" * 21
        assert out.returncode == 0 and (quiet_team / "log-graphics/old.jpg").exists() and "reports 0MB" in out.stdout, out.stdout + out.stderr
        # A build stays while a process works in its worktree, as a server or a check does between the files it reads.
        write(server / "game-map/dist/index.js", 300_000, old)
        working = subprocess.Popen(["python3", "-c", "import time; print('in', flush=True); time.sleep(120)"], cwd=server, stdout=subprocess.PIPE, text=True)
        try:
            assert working.stdout.readline().strip() == "in"
            retention_run = ["python3", str(main / ".agents/team/tools/retention.py"), str(team), str(main), "--limit-mb", "0.1", "--first-port", str(first)]
            out = subprocess.run(retention_run, env=env, capture_output=True, text=True, timeout=300)
            assert out.returncode == 0 and (server / "game-map/dist/index.js").exists(), out.stdout + out.stderr
        finally:
            working.terminate()
            working.wait(timeout=30)
        out = subprocess.run(retention_run, env=env, capture_output=True, text=True, timeout=300)
        assert out.returncode == 0 and not (server / "game-map/dist").exists(), out.stdout + out.stderr
        # 2026-12-06 10:18 graphics' public/game-map went while its static server, started elsewhere with the root in LQ_ROOT and keeping
        # no file open, served it on the map port. A build stays while a process listens on its role's team port from anywhere, while one
        # listens on another team port from inside the worktree, or while one names the worktree in its arguments. Ports from 47310 here.
        listen = lambda port, folder: subprocess.Popen(["python3", "-c", "import socket, sys, time; s = socket.socket(); "
            f"s.bind(('127.0.0.1', {port})); s.listen(); print('up', flush=True); time.sleep(120)"], cwd=folder, stdout=subprocess.PIPE, text=True)
        cases = [(lambda: listen(first + 1, base), "its role's map port, from outside"), (lambda: listen(first + 25, server / "public"), "another team port, from inside"),
                 (lambda: subprocess.Popen(["python3", "-c", "import time; print('up', flush=True); time.sleep(120)", str(server.resolve())], cwd=base, stdout=subprocess.PIPE, text=True), "the worktree in its arguments")]
        for start, case in cases:
            write(server / "public/game-map/index.js", 200_000, old)
            process = start()
            try:
                assert process.stdout.readline().strip() == "up", case
                out = subprocess.run(retention_run, env=env, capture_output=True, text=True, timeout=300)
                assert out.returncode == 0 and (server / "public/game-map/index.js").exists(), (case, out.stdout + out.stderr)
            finally:
                process.terminate()
                process.wait(timeout=30)
        out = subprocess.run(retention_run, env=env, capture_output=True, text=True, timeout=300)
        assert out.returncode == 0 and not (server / "public/game-map").exists(), out.stdout + out.stderr

        # 3. SIGTERM to a check closes its Playwright Chromium: no browser process and no profile folder stay.
        if browser:
            tmp = base / "tmp"
            tmp.mkdir()
            child = subprocess.Popen(["node", "--input-type=module", "-e", f"""
                import {{ launchBrowser }} from {str(ROOT / 'verification/browser.mjs')!r};
                const browser = await launchBrowser();
                await (await browser.newPage()).setContent('<p>check</p>');
                console.log('open'); setInterval(() => {{}}, 1000);
            """], cwd=ROOT, env={**env, "TMPDIR": str(tmp)}, stdout=subprocess.PIPE, text=True)
            assert child.stdout.readline().strip() == "open"
            profiles = list(tmp.glob("playwright_*"))
            browsers = subprocess.run(["pgrep", "-f", str(tmp)], capture_output=True, text=True).stdout.split()
            child.send_signal(signal.SIGTERM)
            assert child.wait(timeout=30) == 143
            time.sleep(1)
            left = subprocess.run(["pgrep", "-f", str(tmp)], capture_output=True, text=True).stdout.split()
            assert profiles and browsers and not left and not list(tmp.glob("playwright_*")), (profiles, browsers, left)
    print("기준 폴더 따라가기: git pull은 브랜치 검사 중에 멈추면 파일만 앞섰고 다음 호출이 브랜치를 맞췄습니다. 새 순서는 검사가 멈추거나 거절해도 바뀐 것이 없고, "
          "브랜치와 파일 사이에서 멈춘 일은 다음 실행이 마쳤으며, 겹치는 수정이 있으면 움직이지 않았습니다.")
    print("팀 실행 폴더: 성공·실패·Ctrl-C·SIGTERM 뒤 로그는 역할의 마지막 성공·실패로 남고 실행 폴더는 지웠습니다. 실행이 띄운 프로세스가 남으면 폴더를 두고 알렸습니다. "
          "보관 상한을 넘으면 다시 만들 수 있는 빌드와 오래된 캡처·로그만 지우고 지운 경로와 크기를 기록했으며, 최근 것·원천 자료나 표시가 든 폴더·"
          "열거나 인수로 쓰는 폴더·프로세스가 일하는 작업 폴더의 빌드, 그 역할의 팀 포트나 작업 폴더 안에서 대기하는 서버·작업 폴더를 인수로 받은 프로세스가 있는 빌드, 스크립트·소스·마지막 로그는 남겼고, 그사이 없어진 파일은 건너뛰었습니다."
          + (" SIGTERM을 받은 검사가 Playwright Chromium을 닫아 프로세스와 프로필 폴더가 남지 않았습니다." if browser else ""))


if __name__ == "__main__":
    if sys.argv[1:] == ["--ports-only"]:
        check_retention_ports()
    elif len(sys.argv) == 1:
        check_team_artifacts(browser=True)
    else:
        raise SystemExit("사용: python3 verification/check_team_artifacts.py [--ports-only]")
