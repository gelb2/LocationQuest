"""Verify package-backed reference enforcement with disposable refs and databases."""
import json
import os
from pathlib import Path
from shutil import copy2, copytree
import subprocess
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parent.parent
ENV = {key: value for key, value in os.environ.items() if not key.startswith("GIT_")}
DOCS = (
    "PRD.md", "CANONICAL.md", "BRANCH-MANAGEMENT.md", "PLACE-DATA-CANON.md", "QUEST-SYSTEM-CANON.md",
    "TIMED-QUEST-EVIDENCE-CANON.md", "WEB-ARCHITECTURE-CANON.md", "INFRASTRUCTURE-MIGRATION-CANON.md",
    "VISUAL-DESIGN-CANON.md", "design/TERRAIN-DATA-CANON.md", "ADR-001-MACOS-NATIVE.md", "package-lock.json",
    "OPERATOR-SECURITY-CANON.md", "lubyanka.json", "lubyanka-oracle.json",
)


def verify(repo):
    def git(*args, rejected=None):
        result = subprocess.run(["git", *args], cwd=repo, env=ENV, capture_output=True, text=True, timeout=120)
        if rejected:
            assert result.returncode != 0 and rejected in result.stderr, (args, result.stdout, result.stderr)
        else:
            assert result.returncode == 0, (args, result.stdout, result.stderr)
        return result.stdout.strip()

    git("init", "--initial-branch=develop")
    git("config", "--local", "user.name", "LocationQuest fixture")
    git("config", "--local", "user.email", "fixture@example.invalid")
    git("config", "--local", "core.hooksPath", str(repo / ".git/hooks"))
    git("config", "--local", "commit.gpgsign", "false")
    git("commit", "--allow-empty", "-m", "Baseline")
    git("branch", "main")
    git("switch", "-c", "feat/test", "develop")

    for path in DOCS:
        (repo / path).parent.mkdir(parents=True, exist_ok=True)
        copy2(ROOT / path, repo / path)
    for path in ("verification", "db", ".githooks", "game-map/geodata", "game-map/public/data"):
        copytree(ROOT / path, repo / path)
    (repo / "node_modules").symlink_to(ROOT / "node_modules", target_is_directory=True)
    subprocess.run(["python3", "verification/install-git-workflow.py"], cwd=repo, env=ENV, check=True, timeout=15)
    git("add", "--", *DOCS, "db", "game-map")
    git("commit", "-m", "Passing candidate")
    passing = git("rev-parse", "HEAD")

    config_path = repo / "lubyanka.json"
    config = config_path.read_bytes()
    config_path.write_text(json.dumps({**json.loads(config), "image": "forbidden-fixture"}))
    git("add", "--", "lubyanka.json")
    git("commit", "-m", "Forbidden runtime configuration", rejected="WORKFLOW-MACOS fail")
    assert git("rev-parse", "HEAD") == passing
    config_path.write_bytes(config)
    git("add", "--", "lubyanka.json")

    handbook = repo / "docs/new-guide.md"
    handbook.parent.mkdir()
    handbook.write_text("# 후보 안내\n\n이 문서에는 PRD 참조가 없습니다.\n")
    git("add", "--", str(handbook))
    git("commit", "--no-verify", "-m", "Missing PRD", rejected="WORKFLOW-CANON")
    assert git("rev-parse", "HEAD") == passing
    handbook.write_text("# 후보 안내\n\n<!-- [PRD](../PRD.md) -->\n")
    git("add", "--", str(handbook))
    git("commit", "-m", "Hidden PRD link", rejected="WORKFLOW-CANON")
    assert git("rev-parse", "HEAD") == passing
    handbook.write_text("# 후보 안내\n\n[최상위 기획 정본](../PRD.md)\n")
    git("add", "--", str(handbook))
    git("commit", "-m", "Document linked to the PRD")
    passing = git("rev-parse", "HEAD")

    # Run the mutation after every product migration, against the active definition.
    migration_dir = repo / "db/migrations"
    number = max(int(path.name[:3]) for path in migration_dir.glob("[0-9][0-9][0-9]_*.sql")) + 1
    mutation = migration_dir / f"{number:03}_fixture_invalid_deadline.sql"
    mutation.write_text("""
DO $mutation$
DECLARE
  active_definition text := pg_get_functiondef('issue_next_quest(uuid, uuid, text, bytea)'::regprocedure);
  deadline_interval text := format('v_offer.duration_seconds * INTERVAL %L', '1 second');
BEGIN
  IF strpos(active_definition, deadline_interval) = 0 THEN
    RAISE EXCEPTION 'Deadline fixture does not match the active issuance function';
  END IF;
  EXECUTE replace(active_definition, deadline_interval, deadline_interval || ' + INTERVAL ' || quote_literal('1 second'));
END;
$mutation$;
""")
    git("add", "--", str(mutation))
    git("commit", "--no-verify", "-m", "Invalid deadline", rejected="QUEST-DEADLINE-STORED fail")
    assert git("rev-parse", "HEAD") == passing
    mutation.unlink()
    git("add", "--", str(mutation))

    permissions = repo / "db/runtime-grants.sql"
    approved_roles = permissions.read_text()
    corrupt_grants = (
        approved_roles.replace("quest_issues, capture_sessions, quest_submissions", "quest_issues, quest_submissions"),
        approved_roles.replace("\nCOMMIT;", '\nGRANT SELECT ON accounts TO :"lq_worker_role";\nCOMMIT;'),
    )
    for text in corrupt_grants:
        assert text != approved_roles
        permissions.write_text(text)
        git("add", "--", str(permissions))
        git("commit", "--no-verify", "-m", "Invalid runtime DB permission", rejected="RUNTIME-DB-ACCESS fail")
        assert git("rev-parse", "HEAD") == passing
    permissions.write_text(approved_roles)
    git("add", "--", str(permissions))

    terrain = repo / "game-map/public/data/gyeongan"
    surface = terrain / json.loads((terrain / "manifest.json").read_text())["layers"]["surface"]["file"]
    approved = surface.read_bytes()
    surface.write_bytes(approved.replace(b'"water"', b'"other"', 1))
    git("add", "--", str(surface))
    git("commit", "--no-verify", "-m", "Altered water", rejected="MAP-SCENE-DATA fail")
    assert git("rev-parse", "HEAD") == passing
    surface.write_bytes(approved)
    git("add", "--", str(surface))

    git("switch", "develop")
    git("merge", "--no-ff", "feat/test")
    git("switch", "main")
    git("merge", "--no-ff", "develop")
    git("branch", "fix/from-main", "main", rejected="현재 develop에서 시작")
    git("switch", "develop")
    git("merge", "--no-ff", "main", rejected="릴리스 커밋을 develop으로 가져올 수 없습니다")

    print("macOS에서 작업 커밋·develop 통합·main 릴리스 통과. 다른 실행 이미지 설정, PRD 링크 누락·주석 링크,"
          " 마감·수면·DB 실행 권한 변경, main 분기·역병합 차단.")


if __name__ == "__main__":
    with TemporaryDirectory(prefix="locationquest-workflow-test-") as folder:
        verify(Path(folder))
