"""Register the recorded area places and course through the product's publication functions."""
import json
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parent.parent


def check_area_course(query, guarded_node, owner_env, actor):
    source = ROOT / "db/places/gyeongan.json"
    area = json.loads(source.read_text())
    query(f"INSERT INTO account_roles SELECT '{actor}', role FROM unnest(ARRAY['place_admin', 'quest_publisher']) role ON CONFLICT DO NOTHING")

    def register(*options):
        return json.loads(subprocess.check_output([*guarded_node, "scripts/register-area-course.mjs", str(source), actor, *options],
                                                  cwd=ROOT, env=owner_env, text=True, timeout=20))

    count = "SELECT count(*) FROM places JOIN place_versions ON place_version_id = current_public_version_id WHERE area_code = 'gyeongan'"
    assert register()["outcome"] == "preview" and query(count) == "0"
    published = register("--publish")
    assert published["outcome"] == "published" and len(published["missions"]) == len(area["places"])
    assert register("--publish")["outcome"] == "existing" and query(count) == str(len(area["places"]))
    assert query(f"SELECT open_join FROM programs WHERE program_id = '{area['program']['id']}'") == "t"
    run, program = area["course"]["runId"], area["program"]["id"]
    query(f"SELECT join_open_program('{actor}', '{program}')")

    def accept(key):
        return query(f"SELECT outcome, issue_id FROM issue_next_quest('{actor}', '{run}', '{key}', NULL)").split("|")

    offered = f"SELECT issue_id IS NOT NULL, offer_digest IS NOT NULL FROM quest_offer_for_run('{actor}', '{run}')"
    outcome, first = accept("area-1")
    assert outcome == "issued" and accept("area-2") == ["open", first] and query(offered) == "t|f"
    query(f"UPDATE quest_issues SET state = 'in_review' WHERE issue_id = '{first}'")
    assert query(offered) == "f|t"
    outcome, second = accept("area-3")
    assert outcome == "issued" and second != first
    query(f"UPDATE quest_issues SET state = 'needs_resubmission' WHERE issue_id = '{first}'")
    assert accept("area-4") == ["open", second]
    query(f"DELETE FROM account_roles WHERE account_id = '{actor}' AND role IN ('place_admin', 'quest_publisher')")
    print(f"경안천 공개 장소 {len(area['places'])}곳과 코스를 등록했고 다시 실행해도 늘지 않았습니다. 심사 중에 다음 미션을 받았습니다.")
