"""Submit photos with device locations and let the inspector approve only those taken at the photo point."""
import json

from check_web_oidc import HOST, ORIGIN


def check_location_approval(request, query, inspect, images, area):
    run, program = area["course"]["runId"], area["program"]["id"]

    def call(method, path, body=None, cookie="", key="", raw=False):
        headers = {"Host": HOST, "Origin": ORIGIN, "Cookie": cookie, "Content-Type": "image/jpeg" if raw else "application/json"}
        if key:
            headers["Idempotency-Key"] = key
        status, answer, text = request(method, path, body=body if raw or body is None else json.dumps(body), header_pairs=True, **headers)
        return status, text, answer

    _, _, answer = call("POST", "/api/programs/" + program + "/join", {})
    cookie = next(value.split(";", 1)[0] for name, value in answer if name.lower() == "set-cookie")

    def submit(index, image, offset, accuracy=8, location=True):
        base = "/api/runs/" + run + "/quests"
        offer = json.loads(call("GET", base, cookie=cookie)[1])["offer"]
        query("UPDATE capture_sessions SET created_at = created_at - interval '1 hour' WHERE state = 'consumed'")
        status, text, _ = call("POST", base, {"offerToken": offer["offerToken"]}, cookie, f"spot-accept-{index}")
        assert status == 201, text
        quest = json.loads(text)["quest"]
        path, spot = "/api/quests/" + quest["issueId"], quest["spot"]
        capture = json.loads(call("POST", path + "/capture-sessions", cookie=cookie, key=f"spot-capture-{index}")[1])
        assert call("PUT", capture["uploadPath"], image, cookie, raw=True)[0] == 204
        body = {"sessionId": capture["sessionId"]}
        if location:
            body["location"] = {"latitude": spot["latitude"] + offset / 111_195, "longitude": spot["longitude"], "accuracy": accuracy}
            assert call("POST", path + "/submissions", {**body, "location": {"latitude": 99}}, cookie, f"spot-bad-{index}")[0] == 400
        status, text, _ = call("POST", path + "/submissions", body, cookie, f"spot-submit-{index}")
        assert status == 201, text
        return quest["issueId"]

    near = submit(1, images[0], 14)
    far = submit(2, images[1], 16.5)
    vague = submit(3, images[2], 2, accuracy=60)
    reused = submit(4, images[0], 3)
    silent = submit(5, images[3], 0, location=False)
    while inspect()["ready"]:
        pass
    state = lambda issue: query(f"SELECT state FROM quest_issues WHERE issue_id = '{issue}'")
    assert state(near) == "approved"
    assert [state(issue) for issue in (far, vague, silent, reused)] == ["in_review"] * 4
    distance = query(f"""SELECT round(distance_m) FROM capture_sessions JOIN quest_issues USING (issue_id)
                         WHERE issue_id = '{far}' AND capture_sessions.state = 'consumed'""")
    assert distance in ("16", "17"), distance
    last = submit(6, images[4], 5)
    inspect()
    view = json.loads(call("GET", "/api/quests/" + last, cookie=cookie)[1])
    assert view["state"] == "approved" and "15m" in view["reviewReason"]
    seen = json.loads(call("GET", "/api/me/places", cookie=cookie)[1])["places"]
    assert len(seen) == 2 and seen[0]["name"] == view["place"] and set(seen[0]) == {"name", "latitude", "longitude"}
    assert json.loads(call("GET", "/api/me/places")[1]) == {"places": []}
    assert query(f"SELECT count(*) FROM test_reward_awards WHERE issue_id = '{last}'") == "1"
    assert "새로 성공한 미션" in call("GET", "/", cookie=cookie)[1]
    base = "/api/runs/" + run + "/quests"
    token = json.loads(call("GET", base, cookie=cookie)[1])["offer"]["offerToken"]
    issue = json.loads(call("POST", base, {"offerToken": token}, cookie, "spot-stopped")[1])["quest"]["issueId"]
    place = query(f"SELECT place_id FROM quest_issues JOIN quest_definitions USING (definition_id) WHERE issue_id = '{issue}'")
    admin = query("SELECT md5('visitor')::uuid")
    assert query(f"SELECT cancel_place_missions('{admin}', '{place}', '공사')") == "-1"
    query(f"INSERT INTO account_roles VALUES ('{admin}', 'place_admin')")
    assert query(f"SELECT cancel_place_missions('{admin}', '{place}', '입구 공사로 접근할 수 없습니다.')") == "1"
    query(f"DELETE FROM account_roles WHERE account_id = '{admin}' AND role = 'place_admin'")
    page = call("GET", "/quests/" + issue, cookie=cookie)[1]
    assert "미션 중지" in page and "입구 공사로 접근할 수 없습니다." in page and "카메라 열기" not in page
    assert json.loads(call("GET", base, cookie=cookie)[1])["outcome"] == "offer"
    print("촬영 지점 15m 안의 사진을 자동 승인했습니다. 반경 밖·큰 오차·위치 없음·재사용 사진은 운영자 심사에 남았습니다.")
