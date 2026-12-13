"""Ships wait in the order they were asked for, and a ship commits the folder at the moment of asking so its owner keeps working.
Everything happens in a disposable repository with gh, npm and npx replaced by stand-ins; the release stops at a coordinator hold.
정본: [조정자 안내](../.agents/team/COORDINATOR.md#배포-순서와-작업-폴더)"""
import os
from pathlib import Path
import shutil
import signal
import subprocess
from tempfile import TemporaryDirectory
import time

ROOT = Path(__file__).resolve().parent.parent
ENV = {key: value for key, value in os.environ.items() if not key.startswith(("GIT_", "LQ_"))}
# Every script passes. The full check writes down the tree it tested and takes a moment, as the real one takes minutes.
NPM = """#!/bin/sh
case "$*" in *check:web*) echo "$(git rev-parse HEAD^{tree})" >> "$LQ_FAKE_TESTED"; sleep 1
  # Once, when asked: another merge lands on develop while this test runs.
  if [ -n "$LQ_FAKE_MOVE" ] && [ -e "$LQ_FAKE_MOVE" ]; then rm "$LQ_FAKE_MOVE"; ( cd "$LQ_FAKE_GITHUB" && git fetch -q origin && git reset -q --hard origin/develop &&
    echo m > moved.txt && git add moved.txt && git commit -qm moved && git push -q origin HEAD:develop ); fi
  # Once, when asked: the test leaves a.txt changed behind a skip-worktree flag (a reset does not restore it) and develop changes a.txt.
  if [ -n "$LQ_FAKE_DIRTY" ] && [ -e "$LQ_FAKE_DIRTY" ]; then rm "$LQ_FAKE_DIRTY"; echo dirty > a.txt; git update-index --skip-worktree a.txt
    ( cd "$LQ_FAKE_GITHUB" && git fetch -q origin && git reset -q --hard origin/develop &&
    echo develop > a.txt && git commit -qam "a from develop" && git push -q origin HEAD:develop ); fi
  exit "${LQ_FAKE_WEB:-0}" ;; esac
"""
GH = """#!/bin/sh
case "$1 $2" in
  "pr create") while [ $# -gt 0 ]; do [ "$1" = --head ] && head=$2; shift; done; echo "https://example.invalid/pull/$head" ;;
  "pr merge") head=${3##*/pull/}; cd "$LQ_FAKE_GITHUB" && git fetch -q origin && git reset -q --hard origin/develop &&
      git merge -q --no-ff --no-edit "origin/$head" && git push -q origin HEAD:develop &&
      echo "$head $(git rev-parse HEAD^{tree})" >> "$LQ_FAKE_MERGED" ;;
  "pr view") grep -q "^${3##*/pull/} " "$LQ_FAKE_MERGED" 2>/dev/null && echo MERGED || echo OPEN ;;
esac
"""
SETTINGS = (("user.name", "fixture"), ("user.email", "fixture@example.invalid"), ("commit.gpgsign", "false"))


def check_team_queue():
    with TemporaryDirectory(prefix="lq-queue-") as folder:
        base = Path(folder)
        team, main, origin, github, bin_dir = base / "state", base / "main", base / "origin.git", base / "github", base / "bin"
        bin_dir.mkdir()
        for name, body in (("npm", NPM), ("npx", "#!/bin/sh\n"), ("gh", GH)):
            (bin_dir / name).write_text(body)
            (bin_dir / name).chmod(0o755)
        env = {**ENV, "PATH": f"{bin_dir}:{ENV['PATH']}", "LQ_TEAM_STATE": str(team), "LQ_LOCK_POLL": "0.2",
               "LQ_FAKE_GITHUB": str(github), "LQ_FAKE_MERGED": str(base / "merged"), "LQ_FAKE_TESTED": str(base / "tested"),
               "LQ_FAKE_LOAD": "0", "LQ_LOAD_LIMIT": "4"}

        def git(where, *args):
            return subprocess.run(["git", *args], cwd=where, env=env, check=True, capture_output=True, text=True, timeout=30).stdout.strip()

        subprocess.run(["git", "init", "-q", "--bare", "--initial-branch=develop", str(origin)], check=True, env=env)
        subprocess.run(["git", "clone", "-q", str(origin), str(main)], check=True, env=env, capture_output=True)
        for setting in SETTINGS:
            git(main, "config", *setting)
        for path in (".agents/team/common.sh", ".agents/team/ship.sh", ".agents/team/release.sh", ".agents/team/tools/retention.py"):
            (main / path).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(ROOT / path, main / path)
        for name in ("verify-tree.mjs", "native-postgres.mjs", "workflow-observations.mjs", "document-authority.mjs", "check-postgres.py",
                     "check_runtime_roles.py", "check-map-data.mjs", "reference-gate.py", "fixtures/f.sql"):
            (main / "verification" / name).parent.mkdir(parents=True, exist_ok=True)
            (main / "verification" / name).write_text("")
        for name in ("lubyanka-oracle.json", "package-lock.json", "a.txt"):
            (main / name).write_text("{}\n")
        (main / ".gitignore").write_text("/.next/\n")
        git(main, "add", "-A"), git(main, "commit", "-qm", "start"), git(main, "push", "-q", "origin", "develop", "develop:main")
        (main / ".git/locationquest-workflow/checks/fixtures").mkdir(parents=True)
        subprocess.run(["git", "clone", "-q", str(origin), str(github)], check=True, env=env, capture_output=True)
        for setting in SETTINGS:
            git(github, "config", *setting)
        team.mkdir()
        (team / "hold-release").write_text("queue check\n")  # the release stops before main and the deployment

        def worktree(role):
            git(main, "worktree", "add", "-q", "-b", f"feat/{role}-1", str(base / role), "develop")
            return base / role

        server, product = worktree("server"), worktree("product")

        def contender(name, then="sleep 0.3"):
            """take_lock in the line, writing down when it got the lock."""
            return subprocess.Popen(["bash", "-c", f'. {main}/.agents/team/common.sh; take_lock {name} || exit 1; echo {name} >> {base}/order; {then}'],
                                    cwd=main, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)

        def until(condition, what, seconds=60):
            for _ in range(seconds * 10):
                if condition():
                    return
                time.sleep(0.1)
            raise AssertionError(what)

        # 1. Four requests made while the lock is held get it in the order they were made; a request whose process died is passed over.
        holder = contender("holder", f"touch {base}/holding; while [ ! -e {base}/go ]; do sleep 0.1; done")
        until(lambda: (base / "holding").exists(), "the holder did not get the lock")
        waiting = []
        for name in ("first", "killed", "second", "third"):
            waiting.append(contender(name))
            until(lambda: len(list((team / "queue").iterdir())) == len(waiting) + 1, f"{name} took no place")
        os.kill(waiting[1].pid, signal.SIGKILL)
        waiting[1].wait(timeout=10)
        # The coordinator asks last and goes first once the lock is free (its release only merges and deploys).
        waiting.append(contender("coordinator"))
        # Its own place, not a count: the killed request's place may still be there, and a count matched before the coordinator joined.
        until(lambda: any(place.name.startswith("0-") for place in (team / "queue").iterdir()), "the coordinator took no place")
        (base / "go").touch()
        for process in (holder, waiting[0], waiting[2], waiting[3], waiting[4]):
            assert process.wait(timeout=60) == 0, process.stdout.read()
        assert (base / "order").read_text().split() == ["holder", "coordinator", "first", "second", "third"], (base / "order").read_text()
        assert not (team / "lock").exists() and not list((team / "queue").iterdir())
        for name in ("holding", "go", "order"):
            (base / name).unlink()

        # 2. Two ships asked for while the lock is held: each commits its folder at once, waits its turn and ships only that commit.
        holder = contender("coordinator", f"touch {base}/holding; while [ ! -e {base}/go ]; do sleep 0.1; done")
        until(lambda: (base / "holding").exists(), "the holder did not get the lock")

        def ship(where, title):
            return subprocess.Popen(["bash", str(main / ".agents/team/ship.sh"), title, "body"], cwd=where, env=env,
                                    stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)

        def pinned(process):
            line = ""
            while "pinned" not in line:
                line = process.stdout.readline()
                assert line, "the ship ended before pinning"
            return line

        (server / "s.txt").write_text("s1\n")
        first = ship(server, "server change")
        assert "pinned" in pinned(first)
        pin = git(server, "rev-parse", "HEAD")
        # The owner keeps working in the folder while the ship waits.
        (server / "s.txt").write_text("s2\n")
        (server / "later.txt").write_text("later\n")
        (product / "p.txt").write_text("p1\n")
        second = ship(product, "product change")
        pinned(second)
        (base / "go").touch()
        outputs = [process.communicate(timeout=120)[0] for process in (first, second)]
        assert holder.wait(timeout=10) == 0 and first.returncode == 0 and second.returncode == 0, outputs
        assert (base / "merged").exists(), outputs
        merged = [line.split() for line in (base / "merged").read_text().splitlines()]
        assert [head for head, _ in merged] == ["feat/server-1", "feat/product-1"], merged
        # Each ship tested exactly the tree that reached develop.
        assert (base / "tested").read_text().split() == [tree for _, tree in merged]
        git(github, "fetch", "-q", "origin")
        assert git(github, "show", "origin/develop:s.txt") == "s1" and git(github, "show", "origin/develop:p.txt") == "p1"
        assert "later.txt" not in git(github, "ls-tree", "--name-only", "origin/develop")
        # The folder kept its later work untouched, on the same branch at the pinned commit.
        assert git(server, "rev-parse", "HEAD") == pin and git(server, "branch", "--show-current") == "feat/server-1"
        assert (server / "s.txt").read_text() == "s2\n" and [line.strip() for line in git(server, "status", "--porcelain").splitlines()] == ["M s.txt", "?? later.txt"]
        assert "RELEASE HELD" in outputs[0] and "waiting:" in outputs[1], outputs
        # Both tested before their turn: the product ship on the commit the server ship tested, and used that result in the lock.
        assert all("앞서 시험한 트리" in output for output in outputs), outputs
        # Nothing of the ships stays: their folders, branches, places in line, the lock and the run folders are gone.
        assert len(git(main, "worktree", "list").splitlines()) == 3 and not git(main, "branch", "--list", "ship/*")
        assert not list((team / "queue").iterdir()) and not (team / "lock").exists() and not list((team / "runs").iterdir())
        # The main checkout followed develop.
        assert git(main, "rev-parse", "HEAD") == git(main, "rev-parse", "origin/develop")

        # 3. A ship killed while it waits leaves its folder, branch and place; the next ship passes the place and removes the rest.
        for name in ("holding", "go"):
            (base / name).unlink()
        holder = contender("coordinator", f"touch {base}/holding; while [ ! -e {base}/go ]; do sleep 0.1; done")
        until(lambda: (base / "holding").exists(), "the holder did not get the lock")
        (server / "later.txt").write_text("later, shipped by the next try\n")
        killed = ship(server, "server second change")
        pinned(killed)
        until(lambda: len(git(main, "worktree", "list").splitlines()) == 4 and "waiting:" in killed.stdout.readline(), "no ship folder")
        killed.kill()
        killed.wait(timeout=10)
        assert git(main, "branch", "--list", "ship/*") and len(list((team / "queue").iterdir())) == 2
        (product / "p.txt").write_text("p2\n")
        third = ship(product, "product second change")
        pinned(third)
        (base / "go").touch()
        out = third.communicate(timeout=120)[0]
        assert holder.wait(timeout=10) == 0 and third.returncode == 0, out
        assert len(git(main, "worktree", "list").splitlines()) == 3 and not git(main, "branch", "--list", "ship/*"), git(main, "worktree", "list")
        assert not list((team / "queue").iterdir()) and not (team / "lock").exists()

        # 4. Frames put off (check:web 75: the Mac stayed busy) still merge and leave the tested commit in frames-pending; another
        # failure of check:web stops before develop. (2026-12-13 사용자 승인)
        (server / "deferred.txt").write_text("d\n")
        put_off = subprocess.run(["bash", str(main / ".agents/team/ship.sh"), "frames put off", "body"], cwd=server,
                                 env={**env, "LQ_FAKE_WEB": "75"}, capture_output=True, text=True, timeout=120)
        assert put_off.returncode == 0 and "프레임 측정 미룸" in put_off.stdout, put_off.stdout + put_off.stderr
        pending = list((team / "frames-pending").iterdir())
        git(github, "fetch", "-q", "origin")
        assert len(pending) == 1 and git(github, "show", "origin/develop:deferred.txt") == "d", pending
        assert subprocess.run(["git", "merge-base", "--is-ancestor", pending[0].name, "origin/develop"], cwd=github, env=env).returncode == 0
        (server / "broken.txt").write_text("b\n")
        broken = subprocess.run(["bash", str(main / ".agents/team/ship.sh"), "web broken", "body"], cwd=server,
                                env={**env, "LQ_FAKE_WEB": "1"}, capture_output=True, text=True, timeout=120)
        git(github, "fetch", "-q", "origin")
        assert "FAILED: check:web" in broken.stdout and "broken.txt" not in git(github, "ls-tree", "--name-only", "origin/develop"), broken.stdout
        assert len(list((team / "frames-pending").iterdir())) == 1

        # 5. Develop moves while a ship tests before its turn: at its turn it merges and tests again inside the lock.
        (base / "move").touch()
        (product / "late.txt").write_text("l\n")
        tested = len((base / "tested").read_text().split())
        late = subprocess.run(["bash", str(main / ".agents/team/ship.sh"), "develop moved meanwhile", "body"], cwd=product,
                              env={**env, "LQ_FAKE_MOVE": str(base / "move")}, capture_output=True, text=True, timeout=120)
        assert late.returncode == 0 and "앞서 시험한 트리" not in late.stdout, late.stdout + late.stderr
        assert len((base / "tested").read_text().split()) == tested + 2, "tested before the turn and again inside the lock"
        git(github, "fetch", "-q", "origin")
        assert git(github, "show", "origin/develop:late.txt") == "l" and git(github, "show", "origin/develop:moved.txt") == "m"
        assert not list((team / "spec").iterdir())
        # frames-off (user instruction 2026-12-13): check:web skips the frames with 75 and the ship says why.
        (team / "frames-off").write_text("until 2026-12-15 00:50 KST\n")
        (server / "off.txt").write_text("o\n")
        off = subprocess.run(["bash", str(main / ".agents/team/ship.sh"), "frames off", "body"], cwd=server,
                             env={**env, "LQ_FAKE_WEB": "75"}, capture_output=True, text=True, timeout=120)
        assert off.returncode == 0 and "frames-off" in off.stdout and len(list((team / "frames-pending").iterdir())) == 2, off.stdout

        # 6. 2026-12-13: a test ahead left the ship folder changed and the merge inside the lock was refused for "local changes". The folder
        # is cleaned (index flags too) before every merge, so the ship merges develop and goes through.
        (base / "dirty").touch()
        (server / "clean.txt").write_text("c\n")
        dirty = subprocess.run(["bash", str(main / ".agents/team/ship.sh"), "folder left dirty", "body"], cwd=server,
                               env={**env, "LQ_FAKE_DIRTY": str(base / "dirty")}, capture_output=True, text=True, timeout=120)
        assert dirty.returncode == 0, dirty.stdout + dirty.stderr
        git(github, "fetch", "-q", "origin")
        assert git(github, "show", "origin/develop:a.txt") == "develop" and git(github, "show", "origin/develop:clean.txt") == "c"

        # 7. One test ahead at a time on the Mac: a ship behind another waits while a live ship holds the slot, and tests ahead once that
        # ship ends. (A ship whose turn it is tests inside the lock and needs no slot.)
        waiter, holding = subprocess.Popen(["sleep", "60"]), subprocess.Popen(["sleep", "60"])
        (team / "queue" / f"0-{waiter.pid}").write_text("coordinator\n")
        (team / "spec" / f"0-{waiter.pid}").write_text("0 fail\n")  # its test ahead failed, so this one tests on develop
        (team / "ahead-test").mkdir()
        (team / "ahead-test" / "pid").write_text(f"{holding.pid}\n")
        (product / "slot.txt").write_text("t\n")
        tested_before_slot = len((base / "tested").read_text().split())
        slot = ship(product, "waits for the slot")
        until(lambda: any("another ship" in times.read_text(errors="replace") for times in (team / "runs").glob("product-*/logs/times")),
              "the ship did not wait for the slot")
        time.sleep(2)
        assert len((base / "tested").read_text().split()) == tested_before_slot, "tested while another ship held the slot"
        holding.kill(), holding.wait(timeout=10)
        until(lambda: len((base / "tested").read_text().split()) == tested_before_slot + 1, "no test ahead after the slot came free")
        waiter.kill(), waiter.wait(timeout=10)
        out = slot.communicate(timeout=120)[0]
        assert slot.returncode == 0 and "앞서 시험한 트리" in out, out
        assert not (team / "ahead-test").exists()

        # 8. A ship behind another does not start testing ahead while the load average is over the core count; at its turn it tests.
        waiter = subprocess.Popen(["sleep", "60"])
        (team / "queue" / f"0-{waiter.pid}").write_text("coordinator\n")
        (team / "spec" / f"0-{waiter.pid}").write_text("0 fail\n")
        (product / "load.txt").write_text("l\n")
        tested_before_load = len((base / "tested").read_text().split())
        loaded = subprocess.Popen(["bash", str(main / ".agents/team/ship.sh"), "load over cores", "body"], cwd=product,
                                  env={**env, "LQ_FAKE_LOAD": "9.5"}, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        until(lambda: any("load 9.5 over 4" in times.read_text(errors="replace") for times in (team / "runs").glob("product-*/logs/times")),
              "the ship did not wait for the load")
        time.sleep(2)
        assert len((base / "tested").read_text().split()) == tested_before_load, "tested ahead with the load over the cores"
        waiter.kill(), waiter.wait(timeout=10)
        out = loaded.communicate(timeout=120)[0]
        assert loaded.returncode == 0 and "부하 평균 9.5가 코어 4개를 넘어" in out, out
        assert len((base / "tested").read_text().split()) == tested_before_load + 1
    print("배포 순서: 잠금을 기다리던 요청 네 개가 요청한 순서대로 잠금을 받았고, 기다리다 죽은 요청은 건너뛰었으며, 마지막에 줄을 선 조정자는 잠금이 풀리자 맨 먼저 받았습니다. "
          "두 배포가 요청 순간에 작업 폴더를 커밋한 뒤 순서대로 그 커밋만 develop에 넣었고, 그동안 작업 폴더에서 고친 파일은 그대로 남았습니다. "
          "시험한 트리가 develop에 들어간 트리와 같았고 배포 폴더·브랜치·대기 표·잠금은 남지 않았습니다. "
          "기다리다 강제로 죽은 배포가 남긴 폴더와 브랜치는 다음 배포가 지웠습니다. 프레임 측정을 미룬 배포(check:web 75)는 병합되고 "
          "시험한 커밋이 frames-pending에 남았으며, 다른 실패는 develop 전에 멈췄습니다. 줄 선 배포는 차례 전에 앞 배포가 시험한 커밋 위에서 시험하고 "
          "차례에 그 결과를 썼으며, 그사이 develop이 움직이면 잠금 안에서 다시 시험했습니다. 시험이 배포 폴더에 바뀐 파일을 남겨도 병합 전에 폴더를 비우고 "
          "develop을 합쳤습니다. 미리 시험은 맥 전체에서 한 번에 한 건만 돌았고, 부하 평균이 코어 수를 넘으면 차례가 올 때까지 시작하지 않았습니다.")


if __name__ == "__main__":
    check_team_queue()
