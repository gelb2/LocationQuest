"""Run folders of the team scripts after a success, a failure, Ctrl-C and SIGTERM, the local output limits, and a check browser
that SIGTERM closes. Everything happens in a disposable folder.
정본: [로컬 산출물 보관](../INFRASTRUCTURE-MIGRATION-CANON.md#로컬-산출물-보관) · [검사 브라우저](../INFRASTRUCTURE-MIGRATION-CANON.md#검사-브라우저)"""
import os
from pathlib import Path
import shutil
import signal
import subprocess
from tempfile import TemporaryDirectory
import time

ROOT = Path(__file__).resolve().parent.parent
ENV = {key: value for key, value in os.environ.items() if not key.startswith(("GIT_", "LQ_"))}


def check_team_artifacts(browser=False):
    with TemporaryDirectory(prefix="lq-artifacts-") as folder:
        base = Path(folder)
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
        for sent, code in ((signal.SIGINT, 130), (signal.SIGTERM, 143)):
            (base / "started").unlink(missing_ok=True)
            process = subprocess.Popen(["bash", str(script), "wait"], env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
            for _ in range(100):
                if (base / "started").exists():
                    break
                time.sleep(0.1)
            process.send_signal(sent)
            output = process.communicate(timeout=30)[0]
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
        out = subprocess.run(["python3", str(main / ".agents/team/tools/retention.py"), str(team), str(main), "--own", str(server),
                              "--limit-mb", "0.5", "--cache-mb", "0.3"], env=env, capture_output=True, text=True, timeout=60)
        assert out.returncode == 0, out.stderr
        gone = {path for path in ("main/.next/cache", "server/.next/cache", "state/log-graphics/old.jpg", "state/cache/node-compile-cache")
                if not (base / path).exists()}
        kept = {path for path in ("server/public/game-map/index.js", "main/game-map/.terrain-cache/source.bin", "main/src/page.ts",
                                  "state/log-graphics/new.jpg", "state/log-server/last-success/web") if (base / path).exists()}
        assert len(gone) == 4 and len(kept) == 5 and runs() == [], (gone, kept, runs(), out.stdout)
        assert "local outputs: reports 1MB, builds 0MB, limit 0.5MB each" in out.stdout and "ended run" in out.stdout, out.stdout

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
    print("팀 실행 폴더: 성공·실패·Ctrl-C·SIGTERM 뒤 로그는 역할의 마지막 성공·실패로 남고 실행 폴더는 지웠습니다. 실행이 띄운 프로세스가 남으면 폴더를 두고 알렸습니다. "
          "보관 상한을 넘으면 다시 만들 수 있는 빌드와 오래된 캡처부터 지우고 최근 것·원천 자료·소스·마지막 로그는 남겼습니다."
          + (" SIGTERM을 받은 검사가 Playwright Chromium을 닫아 프로세스와 프로필 폴더가 남지 않았습니다." if browser else ""))


if __name__ == "__main__":
    check_team_artifacts(browser=True)
