"""Verify branch policy and fast static pre-commit/pre-push hooks in disposable Git repos."""
import json
import os
from pathlib import Path
from shutil import copy2, copytree
import stat
import subprocess
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parent.parent
ENV = {key: value for key, value in os.environ.items() if not key.startswith("GIT_")}
FILES_TO_COPY = (
    "SOURCE-INDEX.md",
    "verification/install-git-workflow.py",
    "verification/check-fast-commit.mjs",
    "verification/draw-rules/frustum-ban.mjs",
    "verification/cheat/cheat-free.mjs",
    "src/shared/server/map-entry.mjs",
    "references/Gemini/ht_03_3_3d.html",
    "references/Gemini/ht_01_molot_3d.html",
    "references/Gemini/argos_ci_3_6.html",
)


def make_git(repo):
    def git(*args, rejected=None):
        result = subprocess.run(["git", *args], cwd=repo, env=ENV, capture_output=True, text=True, timeout=60)
        if rejected:
            assert result.returncode != 0 and rejected in result.stderr, (args, result.stdout, result.stderr)
        else:
            assert result.returncode == 0, (args, result.stdout, result.stderr)
        return result.stdout.strip()
    return git


def find_node_modules():
    candidate = ROOT / "node_modules"
    if candidate.is_dir():
        return candidate
    common = subprocess.run(
        ["git", "rev-parse", "--path-format=absolute", "--git-common-dir"],
        cwd=ROOT, env=ENV, capture_output=True, text=True, check=True,
    ).stdout.strip()
    fallback = Path(common).parent / "node_modules"
    if fallback.is_dir():
        return fallback
    raise RuntimeError("node_modules 디렉터리를 찾을 수 없습니다.")


def seed_repo(repo, hooks_dir=None):
    git = make_git(repo)
    git("init", "--initial-branch=develop")
    git("config", "--local", "user.name", "LocationQuest fixture")
    git("config", "--local", "user.email", "fixture@example.invalid")
    git("config", "--local", "commit.gpgsign", "false")
    if hooks_dir is not None:
        hooks_dir.mkdir(parents=True, exist_ok=True)
        git("config", "--local", "core.hooksPath", str(hooks_dir))
    for rel in FILES_TO_COPY:
        dest = repo / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        copy2(ROOT / rel, dest)
    copytree(ROOT / ".githooks", repo / ".githooks")
    (repo / "node_modules").symlink_to(find_node_modules(), target_is_directory=True)
    return git


def make_executable(path, content):
    path.write_text("#!/bin/sh\n" + content + "\n")
    path.chmod(path.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)


def verify_workflow_and_hooks(base):
    repo = base / "repo"
    remote = base / "origin.git"
    prior_hooks = base / "prior-hooks"
    chain_log = base / "chain.log"
    repo.mkdir()
    prior_hooks.mkdir()

    # Chainable previous hooks + obsolete slow hook marker check.
    make_executable(prior_hooks / "pre-commit", f'echo "prev-pre-commit" >> "{chain_log}"')
    make_executable(
        prior_hooks / "pre-push",
        f'cat > "{base / "pre-push-stdin.txt"}"\necho "prev-pre-push" >> "{chain_log}"',
    )

    git = seed_repo(repo, hooks_dir=prior_hooks)
    subprocess.run(["git", "init", "--bare", str(remote)], env=ENV, check=True, capture_output=True)
    git("remote", "add", "origin", str(remote))
    git("commit", "--allow-empty", "-m", "Empty base")
    git("branch", "main")
    git("push", "-u", "origin", "develop")
    git("switch", "-c", "feat/test", "develop")

    # Install hooks, then seed an obsolete commit-msg hook to confirm cleanup on reinstall.
    subprocess.run(["python3", "verification/install-git-workflow.py"], cwd=repo, env=ENV, check=True, timeout=15)
    installed_hooks = repo / ".git/locationquest-workflow/hooks"
    obsolete_msg = installed_hooks / "commit-msg"
    make_executable(obsolete_msg, "node verification/check-battle-hotpaths.mjs")
    subprocess.run(["python3", "verification/install-git-workflow.py"], cwd=repo, env=ENV, check=True, timeout=15)
    assert not obsolete_msg.exists(), "오래된 느린 훅(commit-msg)은 제거되어야 합니다."

    receipt = json.loads((repo / ".git/locationquest-workflow/origin.json").read_text())
    assert Path(receipt["previous"]).resolve() == prior_hooks.resolve()
    assert (installed_hooks / "pre-commit").read_text().count('node "$gate" --staged') == 1
    assert (installed_hooks / "pre-push").read_text().count('node "$gate" --push') == 1

    # Baseline feature commit (protected originals added with matching SHA-256 passes).
    git("add", "--", "SOURCE-INDEX.md", ".githooks", "references")
    git("commit", "-m", "Baseline")
    assert "prev-pre-commit" in chain_log.read_text()
    git("push", "-u", "origin", "feat/test")
    assert "prev-pre-push" in chain_log.read_text()
    assert (base / "pre-push-stdin.txt").read_text().strip() != ""

    passing = git("rev-parse", "HEAD")

    # 1) frustumCulled = false blocked by pre-commit.
    bad_frustum = repo / "game-map/src/world/bad.js"
    bad_frustum.parent.mkdir(parents=True, exist_ok=True)
    bad_frustum.write_text("mesh.frustumCulled = false;\n")
    git("add", "--", "game-map/src/world/bad.js")
    git("commit", "-m", "Bad frustum", rejected="[frustum-ban]")
    assert git("rev-parse", "HEAD") == passing
    git("reset", "HEAD", "game-map/src/world/bad.js")
    bad_frustum.unlink()

    # 2) Production cheat mark blocked by pre-commit.
    bad_cheat = repo / "public/game-map/cheat-leak.js"
    bad_cheat.parent.mkdir(parents=True, exist_ok=True)
    bad_cheat.write_text("window.__lqCheat = true;\n")
    git("add", "-f", "--", "public/game-map/cheat-leak.js")
    git("commit", "-m", "Cheat leak", rejected="[cheat-free]")
    assert git("rev-parse", "HEAD") == passing
    git("reset", "HEAD", "public/game-map/cheat-leak.js")
    bad_cheat.unlink()

    # 3) Protected original edit and delete blocked by pre-commit.
    orig = repo / "references/Gemini/ht_03_3_3d.html"
    orig_bytes = orig.read_bytes()
    orig.write_bytes(orig_bytes + b"<!-- modified -->\n")
    git("add", "--", "references/Gemini/ht_03_3_3d.html")
    git("commit", "-m", "Tampered original", rejected="[protected-original]")
    assert git("rev-parse", "HEAD") == passing
    orig.write_bytes(orig_bytes)
    git("reset", "HEAD", "references/Gemini/ht_03_3_3d.html")

    # 4) Secret file blocked by pre-commit, while .env.example passes.
    env_file = repo / ".env.local"
    env_file.write_text("SECRET=value\n")
    git("add", "-f", "--", ".env.local")
    git("commit", "-m", "Secret env", rejected="[secret-guard]")
    assert git("rev-parse", "HEAD") == passing
    git("reset", "HEAD", ".env.local")
    env_file.unlink()

    secret_file = repo / ".secrets/api.txt"
    secret_file.parent.mkdir(parents=True, exist_ok=True)
    secret_file.write_text("token\n")
    git("add", "-f", "--", ".secrets/api.txt")
    git("commit", "-m", "Secret dir", rejected="[secret-guard]")
    assert git("rev-parse", "HEAD") == passing
    git("reset", "HEAD", ".secrets/api.txt")
    secret_file.unlink()

    env_example = repo / ".env.example"
    env_example.write_text("ANTHROPIC_API_KEY=\n")
    git("add", "--", ".env.example")
    git("commit", "-m", "Allow env example")
    passing = git("rev-parse", "HEAD")

    # 5) pre-push blocks a commit created with --no-verify containing a synthetic secret.
    synthetic_key = "-".join(("sk", "ant", "api03", "AbCdEf1234567890GhIjKlMnOpQr"))
    leaked = repo / "src/config.js"
    leaked.parent.mkdir(parents=True, exist_ok=True)
    leaked.write_text(f'export const key = "{synthetic_key}";\n')
    git("add", "--", "src/config.js")
    git("commit", "--no-verify", "-m", "Bypassed pre-commit")
    git("push", "origin", "feat/test", rejected="[secret-guard]")
    git("reset", "--hard", passing)

    # 6) Clean push and branch policy enforcement.
    git("push", "origin", "feat/test")
    git("switch", "develop")
    git("merge", "--no-ff", "feat/test")
    git("switch", "main")
    git("merge", "--no-ff", "develop")
    git("branch", "fix/from-main", "main", rejected="현재 develop에서 시작")
    git("switch", "develop")
    git("merge", "--no-ff", "main", rejected="릴리스 커밋을 develop으로 가져올 수 없습니다")

    print("임시 저장소 검증 통과: pre-commit/pre-push 빠른 정적 검사(4종), 훅 체인·정리·멱등성, 브랜치 보호 규칙.")


if __name__ == "__main__":
    with TemporaryDirectory(prefix="locationquest-workflow-test-") as folder:
        verify_workflow_and_hooks(Path(folder))
