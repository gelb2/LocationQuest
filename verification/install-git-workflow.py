"""Install LocationQuest's branch policy and retain the checkout's previous Git hooks."""
import json
import os
from pathlib import Path
import shlex
import shutil
import subprocess


ROOT = Path(__file__).resolve().parent.parent
OBSOLETE_MARKERS = ("check-battle-hotpaths.mjs", "verification/frame-parts")
FAST_GATE_MARKER = "verification/check-fast-commit.mjs"
FAST_GATE_EVENTS = {
    "pre-commit": "--staged",
    "pre-push": "--push",
}


def git(*args, check=True):
    result = subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, check=check)
    return result.stdout.strip()


def write_hook(path, script):
    temporary = path.with_name(path.name + ".new")
    temporary.write_text("#!/bin/sh\n" + script + "\n")
    temporary.chmod(0o755)
    temporary.replace(path)


def is_chainable_hook(path):
    if not path.is_file() or not os.access(path, os.X_OK) or path.name.endswith(".sample"):
        return False
    try:
        content = path.read_text(errors="ignore")
    except OSError:
        return True
    return not any(marker in content for marker in (*OBSOLETE_MARKERS, FAST_GATE_MARKER))


def fast_gate_script(flag, chained=None):
    lines = [
        "set -e",
        f"# LocationQuest fast static gate ({FAST_GATE_MARKER})",
        'if ! command -v node >/dev/null 2>&1; then PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"; fi',
        'repo_root="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"',
        f'gate="$repo_root/{FAST_GATE_MARKER}"',
        'if [ -f "$gate" ]; then',
        f'  node "$gate" {flag}',
        "fi",
    ]
    if chained is not None:
        lines.append(f'exec {shlex.quote(str(chained))} "$@"')
    return "\n".join(lines)


def main():
    git_dir = Path(git("rev-parse", "--absolute-git-dir"))
    installed = git_dir / "locationquest-workflow"
    hooks = installed / "hooks"
    hooks.mkdir(parents=True, exist_ok=True)
    receipt = installed / "origin.json"
    prior = git("config", "--path", "--get", "core.hooksPath", check=False)
    if Path(prior) == hooks:
        prior = json.loads(receipt.read_text())["previous"]
    previous = (ROOT / prior).resolve() if prior else git_dir / "hooks"
    if (previous.parent.name == "lubyanka" and previous.name == "hooks"):
        raise SystemExit("이미 연결된 루비얀카 네이티브 훅은 기존 절차로 관리하세요.")

    if not previous.is_dir():
        previous = Path(git("rev-parse", "--path-format=absolute", "--git-common-dir")) / "hooks"
    previous.mkdir(parents=True, exist_ok=True)
    default_hooks = Path(git("rev-parse", "--path-format=absolute", "--git-common-dir")) / "hooks"
    for event in ("pre-commit", "commit-msg", "pre-push"):
        path = hooks / event
        if path.is_file() and any(marker in path.read_text(errors="ignore") for marker in OBSOLETE_MARKERS):
            path.unlink()
    for path in previous.iterdir():
        if path.name in FAST_GATE_EVENTS or path.name == "reference-transaction":
            continue
        if path.is_file() and os.access(path, os.X_OK) and not path.name.endswith(".sample"):
            write_hook(hooks / path.name, f'exec {shlex.quote(str(path))} "$@"')
    for event, flag in FAST_GATE_EVENTS.items():
        candidate = previous / event
        chained = candidate if is_chainable_hook(candidate) else None
        write_hook(hooks / event, fast_gate_script(flag, chained))
    branch_policy = previous / "reference-transaction"
    if previous == default_hooks or not os.access(branch_policy, os.X_OK):
        branch_policy = installed / "branch-policy"
        shutil.copy2(ROOT / ".githooks/reference-transaction", branch_policy)

    write_hook(hooks / "reference-transaction", f'exec {shlex.quote(str(branch_policy))} "$@"')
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
