"""Miss a mission with the camera open, take it again, and finish the whole course."""
import json
from pathlib import Path

from check_web_oidc import HOST, ORIGIN

AREA = json.loads((Path(__file__).resolve().parent.parent / "db/places/walk-jiwol.json").read_text())


def check_second_chance(request, query, inspect, photo):
    run, places = AREA["course"]["runId"], len(AREA["places"])
    quests = "/api/runs/" + run + "/quests"

    def call(method, path, body=None, cookie="", key="", raw=False):
        headers = {"Host": HOST, "Origin": ORIGIN, "Cookie": cookie, "Content-Type": "image/jpeg" if raw else "application/json"}
        status, answer, text = request(method, path, body=body if raw or body is None else json.dumps(body), header_pairs=True,
                                       **headers, **({"Idempotency-Key": key} if key else {}))
        return status, text and json.loads(text), answer

    answer = call("POST", "/api/programs/" + AREA["program"]["id"] + "/join", {})[2]
    cookie = next(value.split(";", 1)[0] for name, value in answer if name.lower() == "set-cookie")
    offers = lambda: call("GET", quests, cookie=cookie)[1]
    accept = lambda offer, key: call("POST", quests, {"offerToken": offer["offerToken"]}, cookie, key)

    def miss(issue):
        query(f"UPDATE quest_issues SET started_at = now() - interval '9 minutes', deadline_at = now() - interval '1 minute' WHERE issue_id = '{issue}'")
        query(f"UPDATE capture_sessions SET created_at = now() - interval '9 minutes', expires_at = now() - interval '7 minutes' WHERE issue_id = '{issue}'")

    def submit(issue, n):
        spot, path = call("GET", "/api/quests/" + issue, cookie=cookie)[1]["spot"], "/api/quests/" + issue
        query("UPDATE capture_sessions SET created_at = created_at - interval '2 hours' WHERE state = 'consumed'")
        capture = call("POST", path + "/capture-sessions", cookie=cookie, key=f"again-{n}")[1]
        assert call("PUT", capture["uploadPath"], photo(3000 + n), cookie, raw=True)[0] == 204
        place = {"latitude": spot["latitude"] + 0.00003, "longitude": spot["longitude"], "accuracy": 8}
        assert call("POST", path + "/submissions", {"sessionId": capture["sessionId"], "location": place}, cookie, f"sent-{n}")[0] == 201
        while inspect()["ready"]:
            pass

    first = offers()["offer"]
    assert not first["retry"]
    missed = accept(first, "first")[1]["quest"]["issueId"]
    assert call("POST", f"/api/quests/{missed}/capture-sessions", cookie=cookie, key="left-open")[0] == 201
    miss(missed)
    quest = call("GET", "/api/quests/" + missed, cookie=cookie)[1]
    assert quest["state"] == "expired" and quest["canRetry"]

    choice = offers()
    assert choice["offer"]["place"] != first["place"] and not choice["offer"]["retry"]
    assert choice["missed"]["place"] == first["place"] and choice["missed"]["retry"]
    assert accept(first, "stale")[0] == 409  # the first offer cannot be used twice
    status, again, _ = accept(choice["missed"], "again")
    assert status == 201 and again["quest"]["issueId"] == missed and again["quest"]["state"] == "issued"
    assert accept(choice["missed"], "again")[0] == 200 and accept(choice["missed"], "other-tab")[0] == 200
    submit(missed, 0)

    second = accept(offers()["offer"], "second")[1]["quest"]["issueId"]
    for n in range(1, places - 1):
        miss(second) if n == 1 else None
        submit(accept(offers()["offer"], f"next-{n}")[1]["quest"]["issueId"], n)
    last = offers()
    assert last["offer"]["retry"] and "missed" not in last
    assert accept(last["offer"], "last")[1]["quest"]["issueId"] == second
    miss(second)
    assert offers()["outcome"] == "no_candidate" and not call("GET", "/api/quests/" + second, cookie=cookie)[1]["canRetry"]
    found = query(f"SELECT count(*), count(*) FILTER (WHERE state = 'approved') FROM quest_issues WHERE run_id = '{run}'")
    assert found == f"{places}|{places - 1}", found
    print("시간 초과한 미션을 바로 또는 코스 끝에서 한 번 더 받았습니다. 두 번째로 놓친 미션은 다시 나오지 않았습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
