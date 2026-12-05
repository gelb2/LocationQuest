#!/usr/bin/env python3
"""Exercise the installed branch policy in a throwaway Git repository."""

import os
from pathlib import Path
from shutil import copy2
import subprocess
from tempfile import TemporaryDirectory

HOOK = Path(__file__).with_name("reference-transaction")
ENVIRONMENT = {key: value for key, value in os.environ.items() if not key.startswith("GIT_")}


def verify(repo):
    def git(*args, expected_error=None):
        result = subprocess.run(
            ("git", *args), cwd=repo, env=ENVIRONMENT, text=True,
            capture_output=True, timeout=15,
        )
        if expected_error is None:
            assert result.returncode == 0, (args, result.stderr)
        else:
            assert result.returncode != 0 and expected_error in result.stderr, (
                args, result.stdout, result.stderr,
            )
        return result.stdout.strip()

    git("init", "--initial-branch=develop")
    git("config", "--local", "core.hooksPath", ".githooks")
    git("config", "--local", "user.name", "Branch policy test")
    git("config", "--local", "user.email", "branch-test@example.invalid")
    git("config", "--local", "commit.gpgsign", "false")
    git("commit", "--allow-empty", "-m", "Initialize")
    git("branch", "main")
    (repo / ".githooks").mkdir()
    copy2(HOOK, repo / ".githooks/reference-transaction")

    git("switch", "-c", "feat/first", "develop")
    git("commit", "--allow-empty", "-m", "Feature")
    git("switch", "main")
    git("merge", "--no-ff", "feat/first", expected_error="main에는 develop의 통합 커밋만")
    git("reset", "--hard", "HEAD")
    assert git("rev-parse", "main") == git("rev-parse", "develop")
    git("commit", "--allow-empty", "-m", "Direct", expected_error="보호 브랜치에는 병합 커밋만")
    git("switch", "develop")
    git("commit", "--allow-empty", "-m", "Direct", expected_error="보호 브랜치에는 병합 커밋만")
    git("merge", "--no-ff", "feat/first")
    git("switch", "main")
    git("merge", "--no-ff", "develop")
    git("branch", "feat/from-main", "main", expected_error="현재 develop에서 시작")
    main = git("rev-parse", "main")
    develop = git("rev-parse", "develop")

    git("switch", "develop")
    git("merge", "--no-ff", "main", expected_error="릴리스 커밋을 develop으로 가져올 수 없습니다")
    git("reset", "--hard", "HEAD")
    assert git("rev-parse", "develop") == develop
    git("merge", "--ff-only", "main", expected_error="보호 브랜치에는 병합 커밋만")
    assert git("rev-parse", "develop") == develop
    git("branch", "-D", "main", expected_error="생성·삭제")
    assert git("rev-parse", "main") == main

    git("switch", "-c", "fix/next", "develop")
    git("commit", "--allow-empty", "-m", "Fix")
    git("switch", "develop")
    git("merge", "--no-ff", "fix/next")
    git("switch", "main")
    git("merge", "--no-ff", "develop")
    git("update-ref", "refs/heads/main", main, expected_error="이력을 삭제하거나 되돌릴 수 없습니다")
    assert git("rev-parse", "main") != main

    # Automatic maintenance after fetch or pull packs loose refs: each loose main and develop is deleted once packed-refs holds it.
    tips = {ref: git("rev-parse", ref) for ref in ("main", "develop")}
    git("pack-refs", "--all")
    assert {ref: git("rev-parse", ref) for ref in tips} == tips and not (repo / ".git/refs/heads/main").exists()
    packed = (repo / ".git/packed-refs").read_text()
    assert all(f"{tip} refs/heads/{ref}" in packed for ref, tip in tips.items()), packed
    # Packed refs stay protected: deleting, recreating and rewinding them is refused, with and without a loose copy.
    git("switch", "develop")
    git("branch", "-D", "main", expected_error="생성·삭제")
    git("update-ref", "-d", "refs/heads/main", tips["main"], expected_error="생성·삭제")
    git("update-ref", "refs/heads/main", main, expected_error="이력을 삭제하거나 되돌릴 수 없습니다")
    git("update-ref", "refs/heads/main", tips["main"])  # a loose copy at the same commit
    git("update-ref", "-d", "refs/heads/main", tips["main"], expected_error="생성·삭제")
    git("pack-refs", "--all")
    assert {ref: git("rev-parse", ref) for ref in tips} == tips


if __name__ == "__main__":
    with TemporaryDirectory(prefix="locationquest-branch-flow-") as folder:
        repository = Path(folder)
        verify(repository)
    assert not repository.exists()
    print("정상 분기·통합·릴리스와 ref 묶음 정리 통과. main 분기·직접 병합·역병합·직접 커밋·삭제·이력 되돌리기는 묶음 정리 뒤에도 차단.")
