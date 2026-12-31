"""Call every API route without a session and as another participant of the same course."""
import json
from pathlib import Path
import re

from check_web_oidc import HOST, ORIGIN

API = Path(__file__).resolve().parent.parent / "src/app/api"
# Answers without a session, or makes one.
OPEN = {"GET /health", "GET /places/[placeId]", "GET /rankings", "POST /programs/[id]/join",
        "POST /session/end", "POST /session/start", "GET /session/callback", "POST /admin/session/end",
        "GET /map/buildings/[city]/[...file]",  # published building files for visitors: no login, no database (check_buildings.py)
        "GET /map/argos-course", "GET /map/sights", "GET /map/tours",  # saved map courses for visitors: no login, no database (check_map_courses.py)
        "POST /visits",  # counts only, same origin (check_map_courses.py)
        "GET /map/argos-copy"}  # approved game copy for visitors: no login, no database (check_argos_copy.py)
# Answers only the caller's own data, which is empty for someone without a session.
SHARED = {"GET /runs/[runId]/quests", "GET /me/places", "GET /me/next", "GET /me/record", "GET /me/photos", "DELETE /me/photos", "PUT /me/location",
          "GET /me/ai-connections", "GET /me/personal-courses", "DELETE /me/ai-history", "GET /me/name"}


def check_access(request, query, photo):
    def call(method, path, cookie="", body="{}"):
        headers = {"Host": HOST, "Origin": ORIGIN, "Cookie": cookie, "Content-Type": "image/jpeg" if isinstance(body, bytes) else "application/json"}
        status, answer, text = request(method, path, body=None if method == "GET" else body, header_pairs=True,
                                       **headers, **({} if method == "GET" else {"Idempotency-Key": "stranger"}))
        return status, text, next((value.split(";", 1)[0] for name, value in answer if name.lower() == "set-cookie"), "")

    done = query("""SELECT issue_id, run_id, program_id, participation_id, file_id, award_id, submission_id, reviewer_id FROM quest_issues issue
      JOIN quest_submissions USING (issue_id) JOIN evidence_files USING (submission_id) JOIN quest_reviews USING (issue_id, submission_id)
      JOIN test_reward_awards award USING (issue_id, participation_id) JOIN programs USING (program_id)
      WHERE issue.state = 'approved' AND open_join AND NOT EXISTS (SELECT 1 FROM test_reward_claims claim WHERE claim.award_id = award.award_id)
      ORDER BY issue.started_at DESC LIMIT 1""").split("|")
    issue, run, program, owner, file, award, submission = done[:7]
    place = query(f"SELECT place_id FROM quest_issues JOIN quest_definitions USING (definition_id) WHERE issue_id = '{issue}'")
    # The owner also has a mission in progress with the camera open.
    active = query(f"""UPDATE quest_issues SET state = 'issued', deadline_at = now() + interval '9 minutes' WHERE issue_id = (
      SELECT issue_id FROM quest_issues WHERE participation_id = '{owner}' AND state IN ('issued', 'expired') LIMIT 1) RETURNING issue_id""")
    account = query(f"SELECT account_id FROM program_participations WHERE participation_id = '{owner}'")
    session = query(f"SELECT session_id FROM open_capture('{account}', '{active}', 'owner')")
    stranger = call("POST", f"/api/programs/{program}/join")[2]
    state = f"""SELECT md5(string_agg(line, '|' ORDER BY line)) FROM (
      SELECT issue::text AS line FROM quest_issues issue WHERE participation_id = '{owner}'
      UNION ALL SELECT session::text FROM capture_sessions session JOIN quest_issues USING (issue_id) WHERE participation_id = '{owner}'
      UNION ALL SELECT photo::text FROM quest_submissions photo JOIN quest_issues USING (issue_id) WHERE participation_id = '{owner}'
      UNION ALL SELECT claim::text FROM test_reward_claims claim) owned"""
    before, private = query(state), (issue, active, owner, account, file, award, submission, session)

    def fill(path):
        values = {"runId": run, "fileId": file, "awardId": award, "placeId": place, "sessionId": session, "submissionId": submission,
                  "issueId": active, "inviteId": submission, "featureId": submission, "id": program if "programs" in path else submission}
        return "/api" + re.sub(r"\[(\w+)\]", lambda name: values[name[1]], path)

    checked = 0
    for source in sorted(API.rglob("route.ts")):
        path = "/" + source.parent.relative_to(API).as_posix()
        for method in re.findall(r"export async function (GET|POST|PUT|PATCH|DELETE)\b", source.read_text()):
            name = method + " " + path
            body = photo if method == "PUT" else json.dumps({"sessionId": session}) if path.endswith("/submissions") else "{}"
            if name in OPEN:
                continue
            for cookie in ("",) if name == "DELETE /me" else ("", stranger):  # Closing the stranger's own account would end the test.
                status, text, _ = call(method, fill(path), cookie, body)
                assert status >= 400 or name in SHARED, (name, "stranger" if cookie else "no session", status, text[:200])
                assert status < 500, (name, status, text[:200])
                assert not any(value in text for value in private), (name, text[:300])
                checked += 1
    assert query(state) == before, "A stranger changed the owner's data"
    assert call("GET", f"/api/quests/{active}", stranger)[0] == 404
    print(f"API 호출 {checked}건에서 세션이 없거나 다른 참가자일 때 미션·사진·보상을 읽거나 바꾸지 못했습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
