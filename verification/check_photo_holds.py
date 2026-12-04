"""Walk whole courses at running speed, then try the shortcuts that must wait for an operator."""
import json
import math
from pathlib import Path

from check_web_oidc import HOST, ORIGIN

AREAS = Path(__file__).resolve().parent.parent / "db/places"


def meters(a, b):
    middle = math.radians((a["latitude"] + b["latitude"]) / 2)
    return math.hypot(a["latitude"] - b["latitude"], (a["longitude"] - b["longitude"]) * math.cos(middle)) * 111_195


def check_photo_holds(request, query, inspect, photo, used_elsewhere, reviewer_cookie):
    serial = iter(range(10_000))

    def call(method, path, body=None, cookie="", key="", raw=False, **headers):
        headers = {"Host": HOST, "Origin": ORIGIN, "Cookie": cookie, "Content-Type": "image/jpeg" if raw else "application/json", **headers}
        if key:
            headers["Idempotency-Key"] = key
        status, answer, text = request(method, path, body=body if raw or body is None else json.dumps(body), header_pairs=True, **headers)
        return status, text, answer

    def join(area):
        status, _, answer = call("POST", "/api/programs/" + area["program"]["id"] + "/join", {})
        assert status == 200
        return next(value.split(";", 1)[0] for name, value in answer if name.lower() == "set-cookie")

    def play(cookie, area, offset=3.0, image=None, pace=None):
        """Take the next mission. `pace` moves the clock by the walk from the previous place, in metres per second."""
        base, n = "/api/runs/" + area["course"]["runId"] + "/quests", next(serial)
        offer = json.loads(call("GET", base, cookie=cookie)[1])["offer"]
        status, text, _ = call("POST", base, {"offerToken": offer["offerToken"]}, cookie, f"hold-a{n}")
        assert status == 201, text
        quest = json.loads(text)["quest"]
        path, spot = "/api/quests/" + quest["issueId"], quest["spot"]
        seconds = meters(walked.get(cookie, spot), spot) / pace if pace else 7200
        query(f"""UPDATE capture_sessions SET created_at = created_at - interval '{seconds} seconds' WHERE state = 'consumed' AND issue_id IN (
          SELECT issue_id FROM quest_issues WHERE participation_id = (SELECT participation_id FROM quest_issues WHERE issue_id = '{quest["issueId"]}'))""")
        walked[cookie] = spot
        capture = json.loads(call("POST", path + "/capture-sessions", cookie=cookie, key=f"hold-c{n}")[1])
        assert call("PUT", capture["uploadPath"], image or photo(n), cookie, raw=True)[0] == 204
        location = {"latitude": spot["latitude"] + offset / 111_195, "longitude": spot["longitude"], "accuracy": 8}
        status, text, _ = call("POST", path + "/submissions", {"sessionId": capture["sessionId"], "location": location}, cookie, f"hold-s{n}")
        assert status == 201, text
        while inspect()["ready"]:
            pass
        state, hold, submission = query(f"""SELECT issue.state, coalesce(hold, ''), submission_id FROM quest_issues issue JOIN quest_submissions USING (issue_id)
                                            WHERE issue_id = '{quest["issueId"]}'""").split("|")
        assert (state == "approved") == (hold == ""), (state, hold)
        return hold, submission

    walked, honest = {}, 0
    for name in ("namhansanseong", "walk-gonjiam"):
        area = json.loads((AREAS / (name + ".json")).read_text())
        runner = join(area)
        for _ in area["places"]:
            hold = play(runner, area, pace=4)[0]
            assert hold == "", (name, honest, hold)
            honest += 1

    area = json.loads((AREAS / "walk-opo.json").read_text())
    cheat = join(area)
    first = photo(next(serial))
    assert play(cheat, area, image=first)[0] == ""
    hold, submission = play(cheat, area, pace=40)
    assert hold == "too_fast"
    page = request("GET", "/admin/submissions/" + submission, Cookie=reviewer_cookie)[2]
    assert "이동 시간이 너무 짧습니다" in page
    assert play(cheat, area, image=first)[0] == "reused"
    assert play(cheat, area, image=used_elsewhere)[0] == "reused"
    assert play(cheat, area, image=photo(None))[0] == "blank"
    assert play(cheat, area, offset=0)[0] == "" and play(cheat, area, offset=0)[0] == "exact_point"

    # Removing the photo and its distance does not reset the travel time.
    cheat = join(area)
    assert play(cheat, area)[0] == ""
    assert [call("PUT", "/api/me/location", {"agreed": agreed}, cheat)[0] for agreed in (False, True)] == [200, 200]
    assert call("DELETE", "/api/me/photos", cookie=cheat)[0] == 200 and play(cheat, area, pace=40)[0] == "too_fast"

    # Every phone of one network joins until the limit, and another network is not affected.
    near, far = {"X-Forwarded-For": "2001:db8:1:2:a::1"}, {"X-Forwarded-For": "2001:db8:1:3::1"}
    login = {"nickname": "없는사람", "password": "wrong-password"}
    assert [call("POST", "/api/session/login", login, **near)[0] for _ in range(3)] == [401] * 3
    assert query("SELECT count(*) FROM request_counts WHERE used = 3") >= "1"
    query("UPDATE request_counts SET used = 1000 WHERE used = 3")
    assert call("POST", "/api/session/login", login, **{"X-Forwarded-For": "2001:db8:1:2::9, 10.0.0.1"})[0] == 429
    assert call("POST", "/api/session/login", login, **far)[0] == 401
    query("UPDATE request_counts SET ends_at = clock_timestamp() - interval '1 second'")
    assert call("POST", "/api/session/login", login, **near)[0] == 401
    assert query("SELECT count(*) FROM request_counts WHERE position('2001'::bytea IN bucket) > 0") == "0"
    print(f"달리는 속도로 코스 두 개를 완주한 사진 {honest}장을 모두 자동 승인했습니다. 순간 이동·재사용 두 종류·가린 렌즈·좌표 복사는 운영자 심사에 남았습니다. 상한을 넘은 통신망의 로그인만 거절했습니다.")
