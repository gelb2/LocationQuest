"""Turn decisions around as an operator, then remove photos as the participant who took them."""
import json
from pathlib import Path
import re
import shutil

from check_web_oidc import HOST, ORIGIN

AREA = json.loads((Path(__file__).resolve().parent.parent / "db/places/walk-songjeong.json").read_text())


def check_changed_records(request, query, inspect, photo, storage, origin, reviewer_cookie):
    run = AREA["course"]["runId"]
    quests = "/api/runs/" + run + "/quests"

    def call(method, path, body=None, cookie="", key="", raw=False, **headers):
        headers = {"Host": HOST, "Origin": ORIGIN, "Cookie": cookie, "Content-Type": "image/jpeg" if raw else "application/json", **headers}
        status, answer, text = request(method, path, body=body if raw or body is None else json.dumps(body), header_pairs=True,
                                       **headers, **({"Idempotency-Key": key} if key else {}))
        return status, text, answer

    def join():
        answer = call("POST", "/api/programs/" + AREA["program"]["id"] + "/join", {})[2]
        return next(value.split(";", 1)[0] for name, value in answer if name.lower() == "set-cookie")

    def take(cookie, n, offset):
        """Finish the next mission `offset` metres from its point. Returns the mission, its submission and the photo."""
        offer = json.loads(call("GET", quests, cookie=cookie)[1])["offer"]
        issue = json.loads(call("POST", quests, {"offerToken": offer["offerToken"]}, cookie, f"change-{n}")[1])["quest"]["issueId"]
        return issue, *shoot(cookie, issue, n, offset)

    def shoot(cookie, issue, n, offset, image=None):
        path = "/api/quests/" + issue
        spot = json.loads(call("GET", path, cookie=cookie)[1])["spot"]
        query("UPDATE capture_sessions SET created_at = created_at - interval '2 hours' WHERE state = 'consumed'")
        capture = json.loads(call("POST", path + "/capture-sessions", cookie=cookie, key=f"change-c{n}")[1])
        assert call("PUT", capture["uploadPath"], image or photo(5000 + n), cookie, raw=True)[0] == 204
        location = {"latitude": spot["latitude"] + offset / 111_195, "longitude": spot["longitude"], "accuracy": 8}
        assert call("POST", path + "/submissions", {"sessionId": capture["sessionId"], "location": location}, cookie, f"change-s{n}")[0] == 201
        while inspect()["ready"]:
            pass
        return query(f"""SELECT submission_id, file_id FROM quest_submissions JOIN evidence_files USING (submission_id)
                         WHERE issue_id = '{issue}' ORDER BY attempt_no DESC LIMIT 1""").split("|")

    def decide(issue, submission, decision, reason="다시 확인했습니다."):
        version = int(query(f"SELECT state_version FROM quest_issues WHERE issue_id = '{issue}'"))
        status = request("POST", f"/api/admin/submissions/{submission}/review", Origin=origin, Cookie=reviewer_cookie,
                         body=json.dumps({"stateVersion": version, "decision": decision, "reason": reason}),
                         **{"Content-Type": "application/json", "Idempotency-Key": f"change-{submission[:8]}-{version}-{decision}"})[0]
        return status

    def score(cookie):
        """Finished missions and collected points as the participant sees them, and the rank entry."""
        done = json.loads(call("GET", "/api/me/record", cookie=cookie)[1])["done"]
        entry = next((entry for entry in json.loads(call("GET", "/api/rankings?course=" + run, cookie=cookie)[1])["entries"] if entry["me"]), {"done": 0})
        assert entry["done"] == done
        page = call("GET", "/account", cookie=cookie)[1].replace("<!-- -->", "")
        return done, int(re.search(r"점수</dt><dd>(\d+)점", page)[1])

    walker, other = join(), join()
    first, submission, _ = take(walker, 1, 3)
    award = query(f"SELECT award_id FROM test_reward_awards WHERE issue_id = '{first}'")
    assert call("POST", f"/api/rewards/{award}/claim", cookie=walker)[0] == 201 and score(walker) == (1, 10)
    assert decide(first, submission, "needs_resubmission") == decide(first, submission, "approved") == 409
    assert decide(first, submission, "failed", "다른 정류장입니다.") == 201 and score(walker) == (0, 0)
    assert call("POST", f"/api/rewards/{award}/claim", cookie=walker)[0] == 404
    assert "다른 정류장입니다." in call("GET", "/quests/" + first, cookie=walker)[1]
    assert decide(first, submission, "approved") == 201 and score(walker) == (1, 10)
    page = request("GET", "/admin/submissions/" + submission, Cookie=reviewer_cookie)[2].replace("<!-- -->", "")
    assert "실패로 바꾸기" in page and all(text in page for text in ("촬영 지점 15m 안에서 찍은 사진입니다.", "다른 정류장입니다.", "다시 확인했습니다."))
    assert query(f"SELECT string_agg(previous_state || '>' || new_state, ' ' ORDER BY state_version) FROM quest_events WHERE issue_id = '{first}' AND state_version > 2") \
        == "in_review>approved approved>failed failed>approved"

    # A wrong request for another photo can still be approved after the time ran out.
    second, submission, _ = take(walker, 2, 40)
    assert decide(second, submission, "needs_resubmission") == 201
    query(f"UPDATE quest_issues SET started_at = now() - interval '1 hour', deadline_at = now() - interval '1 minute' WHERE issue_id = '{second}'; SELECT expire_due_quests(100)")
    assert decide(second, submission, "approved") == 201 and score(walker)[0] == 2
    assert AREA["places"][1]["name"] in request("GET", "/admin/submissions/decided", Cookie=reviewer_cookie)[2]
    assert request("GET", "/admin/submissions/decided")[0] == 307  # Without the operator sign-in: to /admin/login

    # A moved photo point starts a new record of distances.
    place, version, entrance = query(f"""SELECT place_id, place_version_id, entrance_id FROM quest_issues JOIN quest_definitions USING (definition_id)
                                         WHERE issue_id = '{second}'""").split("|")
    query("INSERT INTO account_roles VALUES (md5('player')::uuid, 'place_admin') ON CONFLICT DO NOTHING")
    outcome = lambda: next(row for row in json.loads(request("GET", "/api/admin/place-outcomes", Cookie=reviewer_cookie)[2])["places"] if row["id"] == place)
    before, spot = outcome(), AREA["places"][1]
    assert before["photos"] > 0 and before["outsideRadius"] > 0
    details = {"name": spot["name"], "kind": spot["kind"], "areaCode": AREA["areaCode"], "address": spot["address"], "items": [],
               "source": {"provider": "현장 확인", "reuseScope": "직접 확인한 정보"},
               "entrances": [{"id": entrance, "label": spot["entrance"], "latitude": spot["latitude"] + 0.0003, "longitude": spot["longitude"]}]}
    proposal = json.dumps({"operation": "update", "details": details})
    assert query(f"SELECT outcome FROM submit_place(md5('player')::uuid, 'moved point', '{place}', '{version}', '{proposal}', '촬영 지점 이동')") == "saved"
    after = outcome()
    assert (after["issued"], after["photos"], after["distanceMeters"]) == (before["issued"], 0, None), after

    third, submission, file = take(walker, 3, 40)
    mine = "/api/me/photos"
    stored = [storage / row for row in query(f"""SELECT object_key::text FROM evidence_files WHERE file_id = '{file}' UNION ALL
                                                 SELECT 'previews/' || object_key || '.' || preview_version FROM evidence_files WHERE file_id = '{file}'""").splitlines()]
    assert all(path.exists() for path in stored) and len(stored) == 2
    assert json.loads(call("GET", mine, cookie=walker)[1]) == {"photos": 3, "inReview": 1}
    assert call("DELETE", mine, cookie=walker, Origin="http://outside.invalid")[0] == 403
    for cookie in (other, reviewer_cookie):
        assert call("DELETE", mine + "?photo=" + file, cookie=cookie)[0] in (200, 401) and all(path.exists() for path in stored)
    assert json.loads(call("DELETE", mine + "?photo=" + file, cookie=walker)[1]) == {"photos": 0, "inReview": 0}
    assert not any(path.exists() for path in stored) and json.loads(call("GET", mine, cookie=walker)[1]) == {"photos": 2, "inReview": 0}
    assert call("GET", f"/api/evidence/{file}/preview", cookie=walker)[0] == 404
    assert query(f"SELECT state FROM quest_issues WHERE issue_id = '{third}'") == "needs_resubmission"
    # The same file cannot come back as a new photo.
    submission, _ = shoot(walker, third, 4, 3, photo(5003))
    assert query(f"SELECT status, hold FROM quest_submissions WHERE submission_id = '{submission}'") == "pending|reused"
    assert decide(third, submission, "approved") == 201
    page = request("GET", "/admin/submissions/decided", Cookie=reviewer_cookie)[2].replace("<!-- -->", "")
    outside, changed = (re.search(label + r"</th><td>(\d+)</td><td>(\d+)%", page) for label in ("촬영 지점 밖, 위치 오차", "자동 승인을 바꿈"))
    assert int(outside[1]) > 0 and int(changed[1]) > 0 and "전에 낸 파일</th>" in page

    # A photo the storage cannot remove stays in the record, and the others go.
    stuck = storage / query(f"SELECT object_key FROM evidence_files JOIN quest_submissions USING (submission_id) WHERE issue_id = '{first}'")
    stuck.rename(aside := stuck.with_suffix(".aside"))
    (stuck / "stuck").mkdir(parents=True)
    assert call("DELETE", mine, cookie=walker)[0] == 503 and json.loads(call("GET", mine, cookie=walker)[1]) == {"photos": 1, "inReview": 0}
    assert query(f"SELECT inspection_state FROM evidence_files WHERE object_key = '{stuck.name}'") == "ready"
    shutil.rmtree(stuck)
    aside.rename(stuck)
    assert json.loads(call("DELETE", mine, cookie=walker)[1]) == {"photos": 0, "inReview": 0} and score(walker) == (3, 10)
    assert query(f"""SELECT count(*), count(distance_m), count(removed_at) FROM program_participations JOIN quest_issues USING (participation_id)
      JOIN quest_submissions USING (issue_id) JOIN capture_sessions USING (capture_session_id) JOIN evidence_files USING (submission_id)
      WHERE participation_id = (SELECT participation_id FROM quest_issues WHERE issue_id = '{first}')""") == "4|0|4"
    assert decide(first, query(f"SELECT submission_id FROM quest_submissions WHERE issue_id = '{first}'"), "failed") == 201
    assert decide(first, query(f"SELECT submission_id FROM quest_submissions WHERE issue_id = '{first}'"), "approved") == 409, "a removed photo cannot be approved"
    print("판정을 바꿀 때마다 점수와 순위가 따라오고 이력이 남았습니다. 참가자가 지운 사진은 저장소에서 사라졌고 점수와 판정은 남았습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
