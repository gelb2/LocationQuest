"""Pass over places that cannot be photographed: refused cases, the second chance, the one skip a course allows, and what operators see."""
import json
from pathlib import Path

from check_web_oidc import HOST, ORIGIN

PLACES = Path(__file__).resolve().parent.parent / "db/places"
TIMED = json.loads((PLACES / "walk-taejeon.json").read_text())
UNTIMED = json.loads((PLACES / "namhansanseong.json").read_text())


def check_skip_place(request, query, inspect, photo, operator_cookie, operator):
    query(f"INSERT INTO account_roles VALUES ('{operator}', 'place_admin') ON CONFLICT DO NOTHING")

    def call(method, path, body=None, cookie="", key="", raw=False):
        headers = {"Host": HOST, "Origin": ORIGIN, "Cookie": cookie, "Content-Type": "image/jpeg" if raw else "application/json"}
        status, answer, text = request(method, path, body=body if raw or body is None else json.dumps(body), header_pairs=True,
                                       **headers, **({"Idempotency-Key": key} if key else {}))
        return status, text, answer

    def join(area):
        answer = call("POST", "/api/programs/" + area["program"]["id"] + "/join", {})[2]
        return next(value.split(";", 1)[0] for name, value in answer if name.lower() == "set-cookie")

    def offers(area, cookie):
        return json.loads(call("GET", "/api/runs/" + area["course"]["runId"] + "/quests", cookie=cookie)[1])

    def accept(area, cookie, offer, key):
        status, text, _ = call("POST", "/api/runs/" + area["course"]["runId"] + "/quests", {"offerToken": offer["offerToken"]}, cookie, key)
        assert status in (200, 201), text
        return json.loads(text)["quest"]["issueId"]

    def skip(issue, cookie, reason="construction"):
        status, text, _ = call("POST", f"/api/quests/{issue}/skip", {"reason": reason}, cookie)
        return status, json.loads(text)

    def submit(issue, cookie, n):
        spot, path = json.loads(call("GET", "/api/quests/" + issue, cookie=cookie)[1])["spot"], "/api/quests/" + issue
        query("UPDATE capture_sessions SET created_at = created_at - interval '2 hours' WHERE state = 'consumed'")
        capture = json.loads(call("POST", path + "/capture-sessions", cookie=cookie, key=f"skip-shot-{n}")[1])
        assert call("PUT", capture["uploadPath"], photo(8600 + n), cookie, raw=True)[0] == 204
        place = {"latitude": spot["latitude"] + 0.00003, "longitude": spot["longitude"], "accuracy": 8}
        assert call("POST", path + "/submissions", {"sessionId": capture["sessionId"], "location": place}, cookie, f"skip-sent-{n}")[0] == 201
        while inspect()["ready"]:
            pass

    # A course with a time limit: the same flow, and the refusals.
    walker, other = join(TIMED), join(TIMED)
    first = offers(TIMED, walker)["offer"]
    issue = accept(TIMED, walker, first, "skip-timed-1")
    assert skip(issue, walker, "anything")[0] == 400
    assert skip(issue, other)[0] == 404, "someone else's mission"
    status, quest = skip(issue, walker, "closed")
    assert status == 200 and quest["state"] == "skipped" and quest["canRetry"], quest
    assert skip(issue, walker, "closed")[1]["state"] == "skipped", "the same request again"
    assert query(f"SELECT count(*), max(reason) FROM quest_skips WHERE issue_id = '{issue}'") == "1|closed"
    assert query(f"SELECT previous_state, new_state FROM quest_events WHERE issue_id = '{issue}' ORDER BY state_version DESC LIMIT 1") == "issued|skipped"
    assert call("POST", f"/api/quests/{issue}/capture-sessions", cookie=walker, key="after-skip")[0] == 409
    choice = offers(TIMED, walker)
    assert choice["offer"]["place"] == TIMED["places"][1]["name"] and choice["missed"]["place"] == first["place"] and choice["missed"]["retry"]
    late = accept(TIMED, walker, choice["offer"], "skip-timed-2")
    query(f"UPDATE quest_issues SET started_at = now() - interval '9 minutes', deadline_at = now() - interval '1 minute' WHERE issue_id = '{late}'")
    assert skip(late, walker)[1]["code"] == "DEADLINE_PASSED"
    third = accept(TIMED, walker, offers(TIMED, walker)["offer"], "skip-timed-3")
    submit(third, walker, 0)
    query(f"UPDATE quest_issues SET state = 'in_review' WHERE issue_id = '{third}'")
    assert skip(third, walker)[1]["code"] == "STATE_CHANGED"
    query(f"UPDATE quest_issues SET state = 'approved' WHERE issue_id = '{third}'")

    # The course without a time limit: skip one place, find the rest, finish, take the skipped one again and skip it once more.
    walker = join(UNTIMED)
    places, run = len(UNTIMED["places"]), UNTIMED["course"]["runId"]
    skipped = accept(UNTIMED, walker, offers(UNTIMED, walker)["offer"], "skip-hill-0")
    page = call("GET", "/quests/" + skipped, cookie=walker)[1]
    assert "이 장소 건너뛰기" in page and "찍을 수 없는 이유" in page and "찍을 것이 없거나 다릅니다" not in page
    assert skip(skipped, walker)[0] == 200
    page = call("GET", "/quests/" + skipped, cookie=walker)[1].replace("<!-- -->", "")
    assert "건너뛴 이유 · 공사 중" in page and "한 번 더 하기" in page and "사진과 함께 제보" in page and "카메라 열기" not in page
    for n in range(1, places):
        submit(accept(UNTIMED, walker, offers(UNTIMED, walker)["offer"], f"skip-hill-{n}"), walker, n)
    found = query(f"SELECT count(*) FILTER (WHERE state = 'approved'), count(*) FILTER (WHERE state = 'skipped') FROM quest_issues WHERE run_id = '{run}'"
                  f" AND participation_id = (SELECT participation_id FROM quest_issues WHERE issue_id = '{skipped}')")
    assert found == f"{places - 1}|1", found
    course = call("GET", "/runs/" + run, cookie=walker)[1].replace("<!-- -->", "")
    assert "코스 완주" in course and f"{places}곳 중 {places - 1}곳을 찾았습니다. 1곳은 건너뛰었습니다." in course and "남한산성 도장" in course, course[-3000:]
    assert "건너뛴 장소 한 번 더 하기" in course
    account = call("GET", "/account", cookie=walker)[1].replace("<!-- -->", "")
    assert "<dt>완주한 코스</dt><dd>1개</dd>" in account and 'class="on"' in account and f"<dd>{places - 1}곳</dd>" in account
    ranking = json.loads(call("GET", "/api/rankings?course=" + run, cookie=walker)[1])
    assert next(entry for entry in ranking["entries"] if entry["me"])["done"] == places - 1, ranking

    # Opening each result claims its points, so later checks that look for unclaimed points do not pick this walker.
    for award in query(f"SELECT award.award_id FROM test_reward_awards award JOIN quest_issues issue USING (issue_id) WHERE issue.run_id = '{run}'"
                       f" AND issue.participation_id = (SELECT participation_id FROM quest_issues WHERE issue_id = '{skipped}')").split():
        assert call("POST", "/api/rewards/" + award + "/claim", cookie=walker)[0] in (200, 201)
    again = offers(UNTIMED, walker)
    assert again["offer"]["retry"] and again["offer"]["place"] == UNTIMED["places"][0]["name"] and "missed" not in again
    assert accept(UNTIMED, walker, again["offer"], "skip-hill-again") == skipped
    assert skip(skipped, walker, "missing")[1]["canRetry"] is False
    assert offers(UNTIMED, walker)["outcome"] == "no_candidate"
    assert query(f"SELECT string_agg(reason, ',' ORDER BY skipped_at) FROM quest_skips WHERE issue_id = '{skipped}'") == "construction,missing"

    def operate(path):
        return request("GET", path, Cookie=operator_cookie)[2].replace("<!-- -->", "")

    outcomes, home = operate("/admin/outcomes"), operate("/admin")
    assert "건너뛴 장소" in outcomes and UNTIMED["places"][0]["name"] in outcomes and TIMED["places"][0]["name"] in outcomes
    assert "공사 중 1 · 찍을 것이 없음 1" in outcomes or "찍을 것이 없음 1 · 공사 중 1" in outcomes, outcomes[-2000:]
    assert "건너뛴 장소</a>" in home and "곳</strong>" in home
    print(f"장소를 건너뛰면 다음 미션이 나오고, 다시 한 번 받을 수 있었습니다. 남한산성 {places}곳 중 1곳을 건너뛰고 {places - 1}곳을 찾자 완주·도장·완주 코스 1개가 됐고 순위는 {places - 1}곳이었습니다."
          " 마감 뒤·심사 중·남의 미션·잘못된 사유는 거절했고, 운영 화면에 건너뛴 장소와 사유가 나왔습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
