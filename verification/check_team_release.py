"""Run the team's release script in a disposable repository, with gh and vercel replaced by stand-ins that only record.
정본: [조정자 안내](../.agents/team/COORDINATOR.md)"""
import os
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parent.parent
ENV = {key: value for key, value in os.environ.items() if not key.startswith(("GIT_", "LQ_"))}
# LQ_FAKE_MIGRATE is how the migration workflow ends: success, nosecret (the owner secret is missing) or anything else for a failure.
GH = """#!/bin/sh
echo "gh $*" >> "$LQ_FAKE_LOG"
case "$1 $2" in
  "pr create") echo https://example.invalid/pull/1 ;;
  "pr merge") git push -q origin refs/remotes/origin/develop:refs/heads/main ;;
  "pr view") echo MERGED ;;
  "workflow run") echo "https://github.com/example/repo/actions/runs/77" ;;
  "run watch") [ "$LQ_FAKE_MIGRATE" = success ] ;;
  "run view") case "$*" in
      *jobs*) if [ "$LQ_FAKE_MIGRATE" = nosecret ]; then echo "소유자 연결 확인"; else echo "마이그레이션과 실행 권한"; fi ;;
      *conclusion*) if [ "$LQ_FAKE_MIGRATE" = success ]; then echo success; else echo failure; fi ;;
    esac ;;
esac
"""
VERCEL = """#!/bin/sh
echo "vercel $*" >> "$LQ_FAKE_LOG"
echo '"readyState": "READY"'
"""


def check_team_release():
    with TemporaryDirectory() as folder:
        base = Path(folder)
        bin_dir, log = base / "bin", base / "calls.log"
        bin_dir.mkdir()
        for name, body in (("gh", GH), ("vercel", VERCEL)):
            (bin_dir / name).write_text(body)
            (bin_dir / name).chmod(0o755)
        env = {**ENV, "PATH": f"{bin_dir}:{ENV['PATH']}", "LQ_FAKE_LOG": str(log), "LQ_TEAM_STATE": str(base / "state")}
        checkout = base / "main"

        def git(*args, cwd=checkout):
            subprocess.run(["git", *args], cwd=cwd, env=env, check=True, capture_output=True, timeout=30)

        def write(path, text="x"):
            (checkout / path).parent.mkdir(parents=True, exist_ok=True)
            (checkout / path).write_text(text)

        def develop_adds(path):
            write(path)
            git("add", path)
            git("commit", "-qm", path)
            git("push", "-q", "origin", "develop")

        def release(*args, **extra):
            log.write_text("")
            result = subprocess.run(["bash", ".agents/team/release.sh", "제목", *args], cwd=checkout, env={**env, **extra},
                                    capture_output=True, text=True, timeout=60)
            return result.returncode, result.stdout + result.stderr, log.read_text()

        git("init", "-q", "--bare", "--initial-branch=main", str(base / "origin.git"), cwd=base)
        git("clone", "-q", str(base / "origin.git"), str(checkout), cwd=base)
        for setting in (("user.name", "fixture"), ("user.email", "fixture@example.invalid"), ("commit.gpgsign", "false")):
            git("config", "--local", *setting)
        for path in (".gitignore", ".vercelignore", ".agents/team/release.sh", ".agents/team/common.sh", ".agents/team/unhold.sh", ".agents/team/ship.sh", ".agents/team/tools/retention.py", "db/migrations/001_start.sql"):
            write(path, (ROOT / path).read_text() if path.startswith(".") else "SELECT 1;")
        # Like the data folders of the map tools: ignored by git, so only .vercelignore keeps them from the upload.
        write(".gitignore", (ROOT / ".gitignore").read_text() + "/data-archive/\n/game-map/.terrain-cache/\n")
        git("add", "-A")
        git("commit", "-qm", "start")
        git("push", "-q", "origin", "HEAD:main", "HEAD:develop")
        git("switch", "-q", "develop")

        # A README beside the migrations is not a database change.
        develop_adds("db/migrations/README.md")
        code, out, calls = release()
        assert code == 0 and "main = develop" in out and "gh pr create" in calls and "vercel deploy --prod --yes" in calls, out

        # A newer migration runs the workflow on develop with the version production has. Without the owner secret main waits (HELD).
        develop_adds("db/migrations/002_more.sql")
        code, out, calls = release(LQ_FAKE_MIGRATE="nosecret")
        assert code == 0 and "HELD" in out and "version 2 first" in out and "NEON_OWNER_DATABASE_URL" in out, out
        assert "gh workflow run migrate.yml --ref develop -f expected=1" in calls and "pr create" not in calls and "vercel" not in calls, calls
        # A failed migration stops before main as well.
        code, out, calls = release(LQ_FAKE_MIGRATE="failure")
        assert code == 1 and "MIGRATION FAILED" in out and "runs/77" not in out and "gh run view 77" in out and "pr create" not in calls, out
        # The coordinator applied it in the editor: no workflow, main follows.
        code, out, calls = release("2")
        assert code == 0 and "main = develop" in out and "vercel deploy" in calls and "workflow" not in calls, out
        # With the secret the workflow migrates and main follows in the same release, database first.
        develop_adds("db/migrations/003_again.sql")
        code, out, calls = release(LQ_FAKE_MIGRATE="success")
        assert code == 0 and "production database at 3 (run 77)" in out and "main = develop" in out, out
        assert calls.index("workflow run migrate.yml --ref develop -f expected=2") < calls.index("pr create") < calls.index("vercel deploy"), calls
        # Changed runtime grants alone also go to the database first.
        develop_adds("db/runtime-grants.sql")
        code, out, calls = release(LQ_FAKE_MIGRATE="success")
        assert code == 0 and "expected=3" in calls and "main = develop" in out, out

        # Python checks run in the main checkout leave bytecode caches, which must not count as changes.
        write("db/places/__pycache__/check.cpython-314.pyc")
        develop_adds("src/page.ts")
        code, out, calls = release()
        assert code == 0 and "main = develop" in out, out

        # Files git ignores are still uploaded unless .vercelignore leaves them out. Too much stops before main.
        write("data-archive/tiles.bin", "x" * 3_000_000)
        write("game-map/.terrain-cache/tiles.bin", "x" * 3_000_000)
        develop_adds("src/other.ts")
        code, out, calls = release(LQ_DEPLOY_LIMIT_MB="2")
        assert code == 1 and "DEPLOY STOPPED before main" in out and "data-archive" in out and "terrain-cache" not in out and calls == "", out
        code, out, calls = release(LQ_DEPLOY_LIMIT_MB="3")
        assert code == 0 and "main = develop" in out and "upload 3MB" in out, out
        # Map tiles add files faster than bytes. The CLI refuses more than 15,000 files, so too many stops before main too.
        for index in range(30):
            write(f"public/tiles/t{index}.json")
        git("add", "public/tiles")
        develop_adds("src/fourth.ts")
        code, out, calls = release(LQ_DEPLOY_LIMIT_FILES="25")
        assert code == 1 and "DEPLOY STOPPED before main" in out and "30 files public/tiles" in out and calls == "", out

        # The coordinator's hold keeps production where it is.
        (base / "state").mkdir(exist_ok=True)
        (base / "state/hold-release").write_text("새 코스 등록 중")
        develop_adds("src/third.ts")
        code, out, calls = release()
        assert code == 0 and "RELEASE HELD by the coordinator: 새 코스 등록 중" in out and calls == "", out

        def script(name, *args, cwd=checkout, extra=None):
            log.write_text("")
            result = subprocess.run(["bash", str(checkout / ".agents/team" / name), *args], cwd=cwd, env={**env, **(extra or {})},
                                    capture_output=True, text=True, timeout=60)
            return result.returncode, result.stdout + result.stderr, log.read_text()

        # The coordinator releases after the hold, past a lock left by a ship that has ended, and only at the version develop needs.
        (base / "state/hold-release").unlink()
        (base / "state/lock").mkdir()
        (base / "state/lock/pid").write_text("999999")
        develop_adds("db/migrations/004_last.sql")
        code, out, calls = script("unhold.sh", "3", "제목")
        assert code == 1 and "develop needs migration 4; production is at 3" in out and calls == "", out
        code, out, calls = script("unhold.sh", "4", "제목")
        assert code == 0 and "main = develop" in out and "vercel deploy" in calls and "workflow" not in calls and not (base / "state/lock").exists(), out
        # Without a version the coordinator releases through the workflow, for instance once the secret is added.
        develop_adds("db/migrations/005_after_secret.sql")
        code, out, calls = script("unhold.sh", "제목", extra={"LQ_FAKE_MIGRATE": "success"})
        assert code == 0 and "expected=4" in calls and "main = develop" in out, out

        # A ship runs only in a worktree of its own role.
        code, out, _ = script("ship.sh", "제목")
        assert code == 1 and "not in the main checkout" in out, out
        git("worktree", "add", "-q", "-b", "feat/other-1", str(base / "server"), "develop")
        code, out, _ = script("ship.sh", "제목", cwd=base / "server")
        assert code == 1 and "unexpected branch feat/other-1" in out, out
    print("팀 배포 스크립트: 마이그레이션 README는 통과, 새 번호 SQL과 실행 권한은 워크플로가 DB에 먼저 적용(비밀값 없음은 보류, 실패는 main 전에 멈춤), __pycache__는 무시, 올릴 크기나 파일 수 초과는 main 전에 멈춤, 조정자 보류, 끝난 배포의 잠금 정리와 판본 확인, 작업 폴더 확인을 일회용 저장소에서 확인했습니다.")


if __name__ == "__main__":
    check_team_release()
