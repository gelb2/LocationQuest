"""Run the team's release script in a disposable repository, with gh, vercel, wrangler and curl replaced by stand-ins that only record.
안내: [조정자 안내](../.agents/team/COORDINATOR.md)"""
import json
import os
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parent.parent
ENV = {key: value for key, value in os.environ.items() if not key.startswith(("GIT_", "LQ_"))}
GH = """#!/bin/sh
echo "gh $*" >> "$LQ_FAKE_LOG"
case "$1 $2" in
  "pr create") echo https://example.invalid/pull/1 ;;
  "pr merge") git push -q origin refs/remotes/origin/develop:refs/heads/main ;;
  "pr view") echo MERGED ;;
esac
"""
# `vercel env run -e production -- <command>` runs the command with production's variables: the owner's address when LQ_FAKE_OWNER
# holds one (the Neon integration's LQ_NEON_DATABASE_URL_UNPOOLED), and VERCEL=1 as the real one sets.
VERCEL = """#!/bin/sh
echo "vercel $*" >> "$LQ_FAKE_LOG"
if [ "$1 $2" = "env run" ]; then
  while [ "$1" != "--" ]; do shift; done; shift
  if [ -n "$LQ_FAKE_OWNER" ]; then export LQ_NEON_DATABASE_URL_UNPOOLED="$LQ_FAKE_OWNER"; else unset LQ_NEON_DATABASE_URL_UNPOOLED; fi
  VERCEL=1 exec "$@"
fi
"""
# The worker's command of this folder: signed in unless LQ_FAKE_SIGNED_OUT, and `deploy` ends as LQ_FAKE_DEPLOY says.
WRANGLER = """#!/bin/sh
echo "wrangler $* token=${CLOUDFLARE_API_TOKEN:-unset}" >> "$LQ_FAKE_LOG"
case "$1" in
  whoami) [ -n "$LQ_FAKE_SIGNED_OUT" ] && echo "You are not authenticated" || echo "You are logged in with an OAuth Token" ;;
  deploy) [ "$LQ_FAKE_DEPLOY" = fail ] && { echo "ERROR A request to the Cloudflare API failed"; exit 1; }; echo "Current Version ID: fixture" ;;
esac
"""
CURL = """#!/bin/sh
printf '%s' "${LQ_FAKE_HEALTH:-200}"
"""
DEPLOYED = "wrangler deploy"
# The migration tool, standing in: records how it was called and ends as LQ_FAKE_MIGRATE says (success, or a refusal).
APPLY = """import { appendFileSync } from 'node:fs';
appendFileSync(process.env.LQ_FAKE_LOG, `apply ${process.argv.slice(2).join(' ')} owner=${process.env.LQ_NEON_DATABASE_URL_UNPOOLED ? 'set' : 'unset'} vercel=${process.env.VERCEL}\\n`);
if (process.env.LQ_FAKE_MIGRATE !== 'success') { console.error('운영 DB 판본이 1이 아니라 0입니다. 아무것도 바꾸지 않았습니다.'); process.exit(1); }
console.log('연결: LQ_NEON_DATABASE_URL_UNPOOLED'); console.log('002_more 시험 실행: UPDATE 2행. 행 수: account_roles 3→0. 되돌렸습니다.');
console.log('002_more 적용'); console.log('실행 권한 적용'); console.log('최고관리자 admin이 있습니다');
"""
# The build cleanup (scripts/clean-builds), standing in: --left ends with 3 when LQ_FAKE_OLD_BUILD names a build, --apply ends as LQ_FAKE_CLEAN says.
CLEAN = """import { appendFileSync } from 'node:fs';
if (process.argv.includes('--left')) { if (process.env.LQ_FAKE_OLD_BUILD) { console.log(process.env.LQ_FAKE_OLD_BUILD); process.exit(3); } process.exit(0); }
appendFileSync(process.env.LQ_FAKE_LOG, `clean ${process.argv.slice(2).join(' ')}\\n`);
if (process.env.LQ_FAKE_CLEAN === 'fail') { console.error('빌드 정리 실패: 시험'); process.exit(1); }
"""
OWNER = "postgresql://owner:not-for-the-log@ep-fixture.example.invalid/neondb"


def check_team_release():
    with TemporaryDirectory() as folder:
        base = Path(folder)
        bin_dir, log = base / "bin", base / "calls.log"
        bin_dir.mkdir()
        for name, body in (("gh", GH), ("vercel", VERCEL), ("curl", CURL)):
            (bin_dir / name).write_text(body)
            (bin_dir / name).chmod(0o755)
        env = {**ENV, "PATH": f"{bin_dir}:{ENV['PATH']}", "LQ_FAKE_LOG": str(log), "LQ_TEAM_STATE": str(base / "state"), "LQ_HEALTH_WAIT": "0", "CLOUDFLARE_API_TOKEN": "map-bucket-only"}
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

        # As ship.sh and unhold.sh run it: under the team lock, held by the shell that calls it.
        LOCKED = 'mkdir -p "$LQ_TEAM_STATE/lock" && echo $$ > "$LQ_TEAM_STATE/lock/pid" && bash .agents/team/release.sh "$@"; code=$?; rm -rf "$LQ_TEAM_STATE/lock"; exit $code'

        def release(*args, locked=True, **extra):
            log.write_text("")
            command = ["bash", "-c", LOCKED, "release", "제목", *args] if locked else ["bash", ".agents/team/release.sh", "제목", *args]
            result = subprocess.run(command, cwd=checkout, env={**env, **extra}, capture_output=True, text=True, timeout=60)
            return result.returncode, result.stdout + result.stderr, log.read_text()

        git("init", "-q", "--bare", "--initial-branch=main", str(base / "origin.git"), cwd=base)
        git("clone", "-q", str(base / "origin.git"), str(checkout), cwd=base)
        for setting in (("user.name", "fixture"), ("user.email", "fixture@example.invalid"), ("commit.gpgsign", "false")):
            git("config", "--local", *setting)
        for path in (".gitignore", ".vercelignore", ".agents/team/release.sh", ".agents/team/common.sh", ".agents/team/unhold.sh", ".agents/team/ship.sh", ".agents/team/tools/retention.py", ".agents/team/tools/leftovers.sh", "db/migrations/001_start.sql"):
            write(path, (ROOT / path).read_text() if path.startswith(".") else "SELECT 1;")
        write("scripts/apply-migrations.mjs", APPLY)
        write("scripts/clean-builds.mjs", CLEAN)
        write("wrangler.jsonc", (ROOT / "wrangler.jsonc").read_text())
        write("package.json", json.dumps({"scripts": {
            "build:cloudflare": 'test -z "$LQ_FAKE_BUILD_FAILS" && echo 정적 파일 3개',
            "check:draw-budget": 'test -z "$LQ_FAKE_OVER_BUDGET"',
        }}))
        write("node_modules/.bin/wrangler", WRANGLER)
        (checkout / "node_modules/.bin/wrangler").chmod(0o755)
        git("add", "-A")
        git("commit", "-qm", "start")
        git("push", "-q", "origin", "HEAD:main", "HEAD:develop")
        git("switch", "-q", "develop")

        # Run by hand it does nothing (2026-12-13 audit H01): without the lock, and with a lock another live process holds.
        develop_adds("db/migrations/README.md")
        code, out, calls = release(locked=False)
        assert code == 1 and "runs only under the team lock" in out and "unhold.sh" in out and calls == "", out
        other = subprocess.Popen(["sleep", "60"])
        try:
            (base / "state/lock").mkdir(parents=True)
            (base / "state/lock/pid").write_text(f"{other.pid}\n")
            code, out, calls = release(locked=False)
            assert code == 1 and "runs only under the team lock" in out and calls == "", out
        finally:
            other.kill(), other.wait(timeout=10)
            shutil.rmtree(base / "state/lock")

        # A README beside the migrations is not a database change.
        code, out, calls = release()
        assert code == 0 and "main = develop" in out and "gh pr create" in calls and DEPLOYED in calls, out

        # A newer migration goes to production's database from this Mac, with the version production has. Without the owner's address
        # in production's variables main waits (HELD).
        develop_adds("db/migrations/002_more.sql")
        code, out, calls = release()
        assert code == 0 and "HELD" in out and "version 2 first" in out and "LQ_NEON_DATABASE_URL_UNPOOLED" in out, out
        assert "vercel env run -e production --" in calls and not any(line.startswith("apply ") for line in calls.splitlines()), calls
        assert "pr create" not in calls and DEPLOYED not in calls, calls
        # A refused or failed migration stops before main as well, and shows the tool's own words, never the address.
        code, out, calls = release(LQ_FAKE_OWNER=OWNER, LQ_FAKE_MIGRATE="failure")
        assert code == 1 and "MIGRATION FAILED" in out and "판본이 1이 아니라 0" in out and "pr create" not in calls, out
        assert "apply --apply lq_web_cf lq_inspector_cf 1 owner=set vercel=1" in calls and "not-for-the-log" not in out, calls
        # The coordinator applied it by hand: nothing runs, main follows.
        code, out, calls = release("2")
        assert code == 0 and "main = develop" in out and DEPLOYED in calls and "env run" not in calls, out
        # With the address the migration runs and main follows in the same release, database first.
        develop_adds("db/migrations/003_again.sql")
        code, out, calls = release(LQ_FAKE_OWNER=OWNER, LQ_FAKE_MIGRATE="success")
        assert code == 0 and "production database at 3" in out and "002_more 적용" in out and "main = develop" in out, out
        # The rehearsal's rows and the `admin` line of the tool reach the release output.
        assert "002_more 시험 실행: UPDATE 2행. 행 수: account_roles 3→0" in out and "최고관리자 admin이 있습니다" in out, out
        assert calls.index("apply --apply lq_web_cf lq_inspector_cf 2") < calls.index("pr create") < calls.index(DEPLOYED), calls
        assert "not-for-the-log" not in out
        # Changed runtime grants alone also go to the database first.
        develop_adds("db/runtime-grants.sql")
        code, out, calls = release(LQ_FAKE_OWNER=OWNER, LQ_FAKE_MIGRATE="success")
        assert code == 0 and "apply --apply lq_web_cf lq_inspector_cf 3" in calls and "main = develop" in out, out

        # The worker is built from this folder. When it is not at main's tree (develop moved on without it), nothing is deployed.
        other = base / "other"
        git("clone", "-q", "--branch", "develop", str(base / "origin.git"), str(other), cwd=base)
        for setting in (("user.name", "fixture"), ("user.email", "fixture@example.invalid"), ("commit.gpgsign", "false")):
            git("config", "--local", *setting, cwd=other)
        (other / "src").mkdir(exist_ok=True)
        (other / "src/elsewhere.ts").write_text("x")
        git("add", "src/elsewhere.ts", cwd=other)
        git("commit", "-qm", "elsewhere", cwd=other)
        git("push", "-q", "origin", "develop", cwd=other)
        code, out, calls = release()
        assert code == 1 and "DEPLOY STOPPED: this folder" in out and DEPLOYED not in calls, out
        git("merge", "-q", "--ff-only", "origin/develop")
        code, out, calls = release()
        assert code == 0 and "main = develop" in out and DEPLOYED in calls, out

        # Python checks run in the main checkout leave bytecode caches, which must not count as changes.
        write("db/places/__pycache__/check.cpython-314.pyc")
        develop_adds("src/page.ts")
        code, out, calls = release()
        assert code == 0 and "main = develop" in out, out

        # The worker is built and the sign-in looked at before anything moves; the shell's map bucket token never reaches the deployment.
        develop_adds("src/other.ts")
        code, out, calls = release(LQ_FAKE_OVER_BUDGET="1")
        assert code == 1 and "DEPLOY STOPPED before main: the new build draws more" in out and not calls, out
        code, out, calls = release(LQ_FAKE_BUILD_FAILS="1")
        assert code == 1 and "DEPLOY STOPPED before main: the worker's build failed" in out and calls == "", out
        code, out, calls = release(LQ_FAKE_SIGNED_OUT="1")
        assert code == 1 and "not signed in to Cloudflare" in out and "pr create" not in calls and DEPLOYED not in calls, out
        code, out, calls = release(LQ_FAKE_DEPLOY="fail")
        assert code == 1 and "DEPLOY FAILED: production still runs the previous version" in out, out
        # A worker that answers badly is reported, with the way back, and gets no tag.
        code, out, calls = release(LQ_FAKE_HEALTH="503")
        assert code == 1 and "/api/health ANSWERS 503" in out and "wrangler rollback" in out and "\ntag " not in out, out
        code, out, calls = release()
        assert code == 0 and "healthy" in out and "\ntag v1.0." in out and "map-bucket-only" not in calls, out + calls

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
        assert code == 0 and "main = develop" in out and DEPLOYED in calls and "env run" not in calls and not (base / "state/lock").exists(), out
        # Without a version the coordinator's release applies what develop needs, as a ship's does.
        develop_adds("db/migrations/005_after_secret.sql")
        code, out, calls = script("unhold.sh", "제목", extra={"LQ_FAKE_OWNER": OWNER, "LQ_FAKE_MIGRATE": "success"})
        assert code == 0 and "apply --apply lq_web_cf lq_inspector_cf 4" in calls and "main = develop" in out, out

        assert "남은 것 없음" in out, out

        # What a develop merge left behind stops the next release before main (2026-12-26): a worktree without a removal plan, a commit
        # that is only on this Mac, a worktree and then a branch whose work is merged, an uncommitted change, a stash.
        develop_adds("db/migrations/README.txt")
        left = base / "left"
        git("worktree", "add", "-q", "-b", "feat/left", str(left), "develop")

        def stopped(reason):
            code, out, calls = script("unhold.sh", "제목", extra={"LQ_FAKE_OWNER": OWNER, "LQ_FAKE_MIGRATE": "success"})
            assert code == 1 and "DEPLOY STOPPED" in out and reason in out and "pr create" not in calls and DEPLOYED not in calls, out
            return out

        stopped("언제 지울지 적은 WORKTREE.md가 없다")
        (left / "WORKTREE.md").write_text("plan")
        (left / "work.txt").write_text("x")
        git("add", "work.txt", cwd=left)
        git("commit", "-qm", "work", cwd=left)
        assert "WORKTREE.md가 없다" not in stopped("원격에 없는 커밋")
        git("push", "-q", "origin", "HEAD:develop", cwd=left)
        stopped("머지가 끝난 작업 사본")
        git("worktree", "remove", "--force", str(left))
        stopped("브랜치 feat/left: 머지가 끝났다")
        git("branch", "-D", "feat/left")
        (checkout / "package.json").write_text((checkout / "package.json").read_text() + "\n")
        stopped("기본 저장소에 미커밋 1개")
        git("stash")
        stopped("보관(stash) 1개")
        git("stash", "drop")
        # A copy with a plan where somebody is working is shown and does not stop the release.
        git("worktree", "add", "-q", "--detach", str(left), "develop")
        (left / "WORKTREE.md").write_text("plan")
        (left / "draft.txt").write_text("x")
        code, out, calls = script("unhold.sh", "제목", extra={"LQ_FAKE_OWNER": OWNER, "LQ_FAKE_MIGRATE": "success"})
        assert code == 0 and "작업 중" in out and "미커밋 1개" in out and "main = develop" in out and DEPLOYED in calls, out
        git("worktree", "remove", "--force", str(left))

        # Older builds count as left behind, and go right after production runs the new version. A failed cleanup is shown and the
        # release stays finished (2026-12-28).
        code, out, calls = script("unhold.sh", "제목", extra={"LQ_FAKE_OWNER": OWNER, "LQ_FAKE_MIGRATE": "success", "LQ_FAKE_OLD_BUILD": ".local-data/dist/old: 앞선 빌드"})
        assert code == 1 and "남은 것: .local-data/dist/old: 앞선 빌드" in out and "DEPLOY STOPPED" in out and "clean " not in calls, out
        develop_adds("db/migrations/README.builds")
        code, out, calls = release()
        assert code == 0 and calls.index(DEPLOYED) < calls.index("clean --apply --why=운영 배포 v1.0."), calls
        develop_adds("db/migrations/README.failed")
        code, out, calls = release(LQ_FAKE_CLEAN="fail")
        assert code == 0 and "빌드 정리 실패: 시험" in out and "빌드 정리를 끝내지 못했다" in out and "main = develop" in out, out

        # A ship runs only in a worktree of its own role.
        code, out, _ = script("ship.sh", "제목")
        assert code == 1 and "not in the main checkout" in out, out
        git("worktree", "add", "-q", "-b", "feat/other-1", str(base / "server"), "develop")
        code, out, _ = script("ship.sh", "제목", cwd=base / "server")
        assert code == 1 and "unexpected branch feat/other-1" in out, out

        # With the map store on, production's map edition moves only with its deployment (2026-12-13 audit C03). The upload names the
        # edition; a release that stops after it deploys nothing, so production keeps reading the lists of its own edition.
        write("map-store.json", '{"enabled": true, "cities": ["seoul"]}')
        write("scripts/upload-map-store.mjs", """if (process.env.LQ_FAKE_UPLOAD === 'fail') { console.log('지도 저장소: 실패 1'); process.exit(1); }
console.log('지도 저장소: 실패 0'); console.log('LQ_MAP_EDITION=0123456789ab');""")
        git("add", "-A")
        git("commit", "-qm", "map store")
        git("push", "-q", "origin", "develop")
        code, out, calls = release(LQ_FAKE_UPLOAD="fail")
        assert code == 1 and "MAP STORE UPLOAD FAILED: main, production and the map edition production reads are unchanged" in out and "pr create" not in calls and DEPLOYED not in calls, out
        develop_adds("db/migrations/006_after_map.sql")
        code, out, calls = release(LQ_FAKE_OWNER=OWNER)
        assert code == 1 and "MIGRATION FAILED" in out and "LQ_MAP_EDITION=0123456789ab" in out and DEPLOYED not in calls, out
        code, out, calls = release(LQ_FAKE_OWNER=OWNER, LQ_FAKE_MIGRATE="success")
        assert code == 0 and "wrangler deploy --var LQ_MAP_EDITION:0123456789ab" in calls and "map edition 0123456789ab" in out, out
    print("팀 배포 스크립트: 마이그레이션 README는 통과, 새 번호 SQL과 실행 권한은 이 맥에서 vercel env run으로 DB에 먼저 적용(소유자 주소 없음은 보류, 실패는 main 전에 멈추고 주소는 출력하지 않음, 시험 실행 행 수와 admin 줄은 출력에 남음), 기준 폴더가 main의 트리가 아니면 배포 전에 멈춤, 잠금 없이 직접 부르면 아무것도 하지 않음, 지도 판본은 배포와 함께만 바뀜(올리기 실패·마이그레이션 실패 때 배포 없음), __pycache__는 무시, 워커 빌드 실패와 로그인 없음은 main 전에 멈춤, 상태 점검이 나쁘면 태그 없이 되돌리는 법을 알림, 앞선 빌드가 남아 있으면 main 전에 멈추고 배포 뒤에 치우며 정리가 실패해도 배포는 끝난 것으로 남음, 조정자 보류, 끝난 배포의 잠금 정리와 판본 확인, 작업 폴더 확인을 일회용 저장소에서 확인했습니다.")


if __name__ == "__main__":
    check_team_release()
