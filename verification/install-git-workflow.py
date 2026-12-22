"""Install LocationQuest's reference gate and retain the checkout's previous Git hooks."""
import json
import os
from pathlib import Path
import shlex
import shutil
import subprocess


ROOT = Path(__file__).resolve().parent.parent


def git(*args, check=True):
    result = subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, check=check)
    return result.stdout.strip()


def write_hook(path, script):
    temporary = path.with_name(path.name + ".new")
    temporary.write_text("#!/bin/sh\n" + script + "\n")
    temporary.chmod(0o755)
    temporary.replace(path)


def main():
    if os.uname().sysname != "Darwin":
        raise SystemExit("ADR-001 · 맥미니 macOS에서 후보 검사를 설치하세요.")
    if not (ROOT / "node_modules/lubyanka-oracle-scaffold/managed.mjs").is_file():
        raise SystemExit("먼저 저장소에서 npm ci를 실행하세요.")
    git_dir = Path(git("rev-parse", "--absolute-git-dir"))
    installed = git_dir / "locationquest-workflow"
    hooks = installed / "hooks"
    hooks.mkdir(parents=True, exist_ok=True)
    receipt = installed / "origin.json"
    prior = git("config", "--path", "--get", "core.hooksPath", check=False)
    if Path(prior) == hooks:
        prior = json.loads(receipt.read_text())["previous"]
    previous = (ROOT / prior).resolve() if prior else Path(git("rev-parse", "--path-format=absolute", "--git-path", "hooks"))
    if (previous.parent.name == "lubyanka" and previous.name == "hooks"):
        raise SystemExit("이미 연결된 루비얀카 네이티브 훅은 기존 절차로 관리하세요.")

    for path in previous.iterdir():
        if path.is_file() and os.access(path, os.X_OK) and not path.name.endswith(".sample"):
            write_hook(hooks / path.name, f'exec {shlex.quote(str(path))} "$@"')
    branch_policy = previous / "reference-transaction"
    if not os.access(branch_policy, os.X_OK):
        branch_policy = installed / "branch-policy"
        shutil.copy2(ROOT / ".githooks/reference-transaction", branch_policy)

    harness = installed / "checks"
    harness.mkdir(exist_ok=True)
    for path in ["verify-tree.mjs", "native-postgres.mjs", "workflow-observations.mjs", "document-authority.mjs",
                 "check-postgres.py", "check_runtime_roles.py", "check-map-data.mjs", "reference-gate.py", "machine-lock.mjs"]:
        shutil.copy2(ROOT / "verification" / path, harness / path)
    shutil.copytree(ROOT / "verification/fixtures", harness / "fixtures", dirs_exist_ok=True)
    shutil.copy2(ROOT / "lubyanka-oracle.json", harness / "lubyanka-oracle.json")
    # The building check of Namsan left the hooks (2026-12-20): what an earlier install put there goes.
    shutil.rmtree(harness / "namsan", ignore_errors=True)
    for event in ("pre-commit", "pre-push"):
        original = next((path for path in (previous / event, git_dir / "hooks" / event) if path.exists() and path.parent != hooks), None)
        steps = []
        if event == "pre-commit":
            steps.append("node verification/check-battle-hotpaths.mjs --staged || exit $?")
        if original:
            steps.append(f'exec {shlex.quote(str(original))} "$@"')
        if steps:
            write_hook(hooks / event, "\n".join(steps))
        else:
            (hooks / event).unlink(missing_ok=True)
    argv = ["python3", str(harness / "reference-gate.py"), str(ROOT), str(branch_policy)]
    write_hook(hooks / "reference-transaction", f'exec {shlex.join(argv)} "$@"')
    receipt.write_text(json.dumps({"previous": str(previous)}) + "\n")

    common = Path(git("rev-parse", "--path-format=absolute", "--git-common-dir"))
    if git_dir != common or git("config", "--bool", "--get", "extensions.worktreeConfig", check=False) == "true":
        git("config", "--local", "extensions.worktreeConfig", "true")
        git("config", "--worktree", "core.hooksPath", str(hooks))
    else:
        git("config", "--local", "core.hooksPath", str(hooks))
    print(hooks)


if __name__ == "__main__":
    main()
