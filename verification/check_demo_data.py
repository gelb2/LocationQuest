"""The demo records go in, show in the course ranking, and leave the database as it was. DEMO-SCRIPT.md#시연-기록-넣기와-지우기"""
import json
import subprocess
from pathlib import Path

from check_web_oidc import HOST, ORIGIN

ROOT = Path(__file__).resolve().parent.parent


def check_demo_data(request, query, guarded_node, owner_env, web_url):
    def script(*arguments, env=owner_env):
        result = subprocess.run([*guarded_node, "scripts/demo-data.mjs", *arguments], cwd=ROOT, env=env, text=True, capture_output=True, timeout=40)
        return result.returncode, (json.loads(result.stdout) if result.returncode == 0 else result.stderr.strip())

    def tables():
        """Every table but the request counters and session times that the ranking request in between touches."""
        names = query("SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename NOT IN ('request_counts', 'participant_web_sessions') ORDER BY 1").split()
        return {name: query(f"SELECT count(*) || ' ' || coalesce(md5(string_agg(row::text, '|' ORDER BY row::text)), '') FROM {name} row") for name in names}

    area = json.loads((ROOT / "db/places/gyeongan.json").read_text())
    status, headers, _ = request("POST", f"/api/programs/{area['program']['id']}/join", body="{}", header_pairs=True,
                                 Host=HOST, Origin=ORIGIN, **{"Content-Type": "application/json"})
    cookie = next(value.split(";", 1)[0] for name, value in headers if name.lower() == "set-cookie")
    before = tables()

    code, message = script("seed", "--apply", env={**owner_env, "DATABASE_URL": web_url})
    assert code == 1 and "DB 소유자가 아닙니다" in message, message
    code, preview = script("seed")
    assert code == 0 and not preview["applied"] and preview["after"] == {"participants": 5, "missions": 32, "approved": 32}, preview
    assert tables() == before, "a preview leaves nothing behind"

    assert script("seed", "--apply")[1]["after"]["approved"] == 32
    assert script("seed", "--apply")[1]["before"]["approved"] == 32, "seeding again replaces the records"
    status, _, body = request("GET", "/api/rankings?course=" + area["course"]["runId"], Host=HOST, Origin=ORIGIN, Cookie=cookie)
    entries = json.loads(body)["entries"]
    assert status == 200 and [(entry["name"], entry["done"]) for entry in entries if entry["name"].startswith("시연 참가자 ")] == [
        ("시연 참가자 1", 8), ("시연 참가자 2", 6), ("시연 참가자 3", 5), ("시연 참가자 5", 2), ("시연 참가자 4", 1)], entries
    assert query("""SELECT count(*) FROM quest_issues issue JOIN program_participations USING (participation_id) JOIN account_credentials USING (account_id)
                    LEFT JOIN quest_submissions photo ON photo.issue_id = issue.issue_id AND photo.accepted_at > issue.started_at AND photo.accepted_at < issue.deadline_at
                    WHERE nickname LIKE '시연 참가자 %' AND (photo.accepted_at IS NULL OR photo.accepted_at > statement_timestamp())""") == "0", "every demo photo is in the past and before its deadline"

    code, removed = script("remove", "--apply")
    assert code == 0 and removed["after"] == {"participants": 0, "missions": 0, "approved": 0}, removed
    after = tables()
    assert after == before, [name for name in before if after.get(name) != before[name]]
    print("시연 기록: 참가자 5명, 승인 미션 32건을 넣고 코스 순위에서 확인한 뒤 지워 모든 표가 넣기 전과 같음")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
