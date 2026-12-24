"""Move one photo point, open the course again and check what a participant in the middle of it sees."""
import json
from pathlib import Path
import subprocess

from check_web_oidc import HOST, ORIGIN

ROOT = Path(__file__).resolve().parent.parent


def check_course_edition(request, query, origin, cookie, guarded_node, owner_env, actor):
    source = ROOT / "db/places/walk-sinhyeon.json"
    area = json.loads(source.read_text())
    run, program, names = area["course"]["runId"], area["program"]["id"], [place["name"] for place in area["places"]]
    query(f"INSERT INTO account_roles SELECT '{actor}', role FROM unnest(ARRAY['place_admin', 'quest_publisher']) role ON CONFLICT DO NOTHING")

    def operate(method, path, data=None, web_origin=origin, key="edition-check"):
        status, _, body = request(method, path, body=json.dumps(data) if data is not None else None, Origin=web_origin, Cookie=cookie,
                                  **{"Content-Type": "application/json", "Idempotency-Key": key})
        return status, body.replace("<!-- -->", "")

    before = set(query("SELECT account_id FROM accounts").split())
    joined = request("POST", "/api/programs/" + program + "/join", body="{}", header_pairs=True, Host=HOST, Origin=ORIGIN, **{"Content-Type": "application/json"})
    walker = next(value.split(";", 1)[0] for key, value in joined[1] if key.lower() == "set-cookie")
    account = (set(query("SELECT account_id FROM accounts").split()) - before).pop()
    query(f"""INSERT INTO quest_issues (program_id, participation_id, run_id, quest_identity_id, definition_id, published_copy, started_at, deadline_at, state)
      SELECT program_id, participation_id, run_id, quest_identity_id, definition_id, '시험', now() - interval '1 hour', now() - interval '30 minutes', 'approved'
      FROM program_participations JOIN course_runs USING (program_id) JOIN course_slots USING (run_id) JOIN quest_definitions USING (definition_id)
      WHERE account_id = '{account}' AND run_id = '{run}' AND position = 1""")

    place, version = query(f"""SELECT place_id, current_public_version_id FROM course_slots JOIN quest_definitions USING (definition_id) JOIN places USING (place_id)
                               WHERE run_id = '{run}' AND position = 3""").split("|")
    entrance = query(f"SELECT entrance_id FROM place_entrance_versions WHERE place_version_id = '{version}'")
    recorded = area["places"][2]
    edit = {"operation": "update", "placeId": place, "baseVersionId": version, "publishReason": "촬영 지점 이동", "details": {
        "name": recorded["name"], "kind": recorded["kind"], "areaCode": area["areaCode"], "address": recorded["address"], "items": [],
        "source": {"provider": "현장 확인", "reuseScope": "직접 확인한 정보"},
        "entrances": [{"id": entrance, "label": recorded["entrance"], "latitude": recorded["latitude"] + 0.0002, "longitude": recorded["longitude"]}]}}
    assert "코스 다시 열기" not in operate("GET", "/admin/places/" + place)[1]
    status, body = operate("POST", "/api/place-submissions", edit)
    assert status in (200, 201), body
    assert "코스 다시 열기" in operate("GET", "/admin/places/" + place)[1]

    path = "/api/admin/quest-courses/" + run + "/edition"
    assert operate("POST", path, web_origin="http://outside.invalid")[0] == 403
    status, body = operate("POST", path)
    assert status == 201, body
    edition = json.loads(body)["runId"]
    assert operate("POST", path)[0] == 409
    assert query(f"""SELECT string_agg(version.name, ',' ORDER BY position) FROM course_slots JOIN quest_definitions USING (definition_id)
                     JOIN places USING (place_id) JOIN place_versions version ON version.place_version_id = current_public_version_id
                       AND version.place_version_id = quest_definitions.place_version_id WHERE run_id = '{edition}'""") == ",".join(names)
    assert query(f"SELECT (SELECT paused_at IS NOT NULL FROM course_runs WHERE run_id = '{run}'), (SELECT paused_at IS NULL FROM course_runs WHERE run_id = '{edition}')") == "t|t"

    status, headers, _ = request("GET", "/runs/" + run, Host=HOST, Cookie=walker)
    assert status == 307 and {key.lower(): value for key, value in headers.items()}["location"].endswith("/runs/" + edition)
    page = request("GET", "/runs/" + edition, Host=HOST, Cookie=walker)[2].replace("<!-- -->", "")
    assert f"찾은 장소 1 / {len(names)}" in page and "미션 수락" in page and names[1] in page
    again = subprocess.run([*guarded_node, "scripts/register-area-course.mjs", str(source), actor, "--publish"], cwd=ROOT, env=owner_env, text=True, capture_output=True, timeout=40)
    assert again.returncode == 0 and json.loads(again.stdout)["outcome"] == "existing", again.stdout + again.stderr

    place, version = query(f"""SELECT place_id, current_public_version_id FROM course_slots JOIN quest_definitions USING (definition_id) JOIN places USING (place_id)
                               WHERE run_id = '{edition}' AND position = 5""").split("|")
    close = {"operation": "close", "placeId": place, "baseVersionId": version, "publishReason": "정류장 철거"}
    assert operate("POST", "/api/place-submissions", close, key="edition-close")[0] in (200, 201)
    assert "코스 다시 열기" in operate("GET", "/admin/places")[1]
    status, body = operate("POST", "/api/admin/quest-courses/" + edition + "/edition")
    assert status == 201, body
    shorter = request("GET", "/runs/" + json.loads(body)["runId"], Host=HOST, Cookie=walker)[2].replace("<!-- -->", "")
    assert f"찾은 장소 1 / {len(names) - 1}" in shorter
    print("장소 좌표를 고친 뒤 코스를 같은 순서로 다시 열었고, 하던 참가자의 기록과 이전 주소가 새 판본으로 이어졌습니다. 폐점한 장소는 다시 연 코스에서 빠졌습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
