"""Verify quest CMS authorization and the course-to-participant contract."""
from concurrent.futures import ThreadPoolExecutor
import json


def check_quest_cms(request, query, origin, cookie, fixture_id):
    root = "/api/admin/quest-drafts"
    program, draft, archived = map(fixture_id, ("cms program", "cms draft", "cms archived"))
    player, visitor = map(fixture_id, ("player", "visitor"))
    query(f"""
      INSERT INTO programs VALUES ('{program}');
      INSERT INTO program_participations (program_id, account_id) VALUES ('{program}', '{player}'), ('{program}', '{visitor}');
    """)

    def call(method, path, data=None, web_cookie=cookie, web_origin=origin, **headers):
        code, _, body = request(method, path, body=json.dumps(data) if data is not None else None,
                                Origin=web_origin, Cookie=web_cookie, **{"Content-Type": "application/json", **headers})
        return code, json.loads(body)

    def assert_code(method, path, data, expected, **kwargs):
        code, result = call(method, path, data, **kwargs)
        assert code == expected, (code, result)
        return result

    values = {"id": draft, "programId": program, "title": "공원 표지 코스", "areaCode": "test"}
    assert_code("POST", root, values, 401, web_cookie="")
    assert_code("POST", root, values, 403)
    query(f"INSERT INTO account_roles VALUES ('{player}', 'quest_editor')")
    assert_code("POST", root, values, 403, web_origin="http://outside.invalid")
    assert 'href="/admin/quests"' in request("GET", "/admin", Cookie=cookie)[2]  # The menu of the operator site
    assert "초안 만들기" in request("GET", "/admin/quests", Cookie=cookie)[2]
    assert assert_code("POST", root, values, 201)["revision"] == 1
    assert assert_code("POST", root, values, 200)["id"] == draft
    assert_code("POST", root, {**values, "title": "변경된 요청"}, 409)
    detail = root + "/" + draft
    assert assert_code("GET", detail, None, 200)["missions"] == []
    assert assert_code("GET", detail + "/preview", None, 409)["code"] == "COURSE_INPUT_REJECTED"

    sign = {"kind": "entrance-sign", "placeId": fixture_id("park"), "placeVersionId": fixture_id("park v1"),
            "entranceId": fixture_id("enter park"), "durationSeconds": 360}
    assert assert_code("PATCH", detail, {"title": values["title"], "revision": 1, "missions": [sign, sign]}, 200)["revision"] == 2
    assert assert_code("GET", detail + "/preview", None, 409)["code"] == "COURSE_INPUT_REJECTED"
    assert_code("PATCH", detail, {"title": values["title"], "revision": 1, "missions": []}, 409)
    edit = {"title": "공원 표지판", "revision": 2, "missions": [sign]}
    with ThreadPoolExecutor(2) as pool:
        responses = list(pool.map(lambda _: call("PATCH", detail, edit), range(2)))
    assert sorted(code for code, _ in responses) == [200, 409]
    page = request("GET", "/admin/quests/" + draft, Cookie=cookie)
    assert page[0] == 200 and "공원 표지판" in page[2] and "미션 삭제" in page[2]
    preview = assert_code("GET", detail + "/preview", None, 200)
    assert preview["revision"] == 3 and preview["missions"][0]["durationSeconds"] == 360
    assert "표지판 전체" in preview["missions"][0]["action"]
    approval = {"digest": preview["digest"], "revision": preview["revision"]}
    assert_code("POST", detail + "/publish", approval, 403)
    assert query(f"SELECT count(*) FROM course_runs WHERE run_id = '{draft}'") == "0"

    assert_code("POST", root, {**values, "id": archived, "title": "폐기 시험"}, 201)
    assert_code("DELETE", root + "/" + archived, {"revision": 1}, 200)
    assert query(f"SELECT state FROM quest_course_drafts WHERE draft_id = '{archived}'") == "archived"
    assert "폐기 시험" not in request("GET", "/admin/quests", Cookie=cookie)[2]

    query(f"DELETE FROM account_roles WHERE account_id = '{player}' AND role = 'quest_editor';"
          f"INSERT INTO account_roles VALUES ('{player}', 'quest_publisher')")
    assert_code("PATCH", detail, {**edit, "revision": 3}, 403)
    assert assert_code("POST", detail + "/publish", {**approval, "digest": "0" * 64}, 409)["code"] == "PREVIEW_CHANGED"
    assert assert_code("POST", detail + "/publish", approval, 201)["runId"] == draft
    assert assert_code("POST", detail + "/publish", approval, 200)["outcome"] == "existing"
    assert_code("DELETE", detail, {"revision": 4}, 403)
    assert query(f"""SELECT count(*) FROM course_slots s JOIN quest_definitions d USING (definition_id)
                    WHERE s.run_id = '{draft}' AND d.quest_identity_id = '{fixture_id('park_sign')}'""") == "1"

    run = "/api/runs/" + draft + "/quests"
    offered = assert_code("GET", run, None, 200)["offer"]
    assert offered["action"] == preview["missions"][0]["action"]
    issue = assert_code("POST", run, {"offerToken": offered["offerToken"]}, 201,
                        **{"Idempotency-Key": "cms-accept"})["quest"]
    started = query(f"SELECT started_at FROM quest_issues WHERE issue_id = '{issue['issueId']}'")
    visitor_offer = query(f"SELECT encode(offer_digest, 'hex') FROM quest_offer_for_run('{visitor}', '{draft}')")
    pause = "/api/admin/quest-courses/" + draft + "/availability"
    change = {"version": 1, "paused": True, "reason": "입구 공사 점검"}
    assert assert_code("PATCH", pause, change, 200)["outcome"] == "changed"
    assert_code("PATCH", pause, {**change, "paused": False}, 409)
    assert query(f"SELECT offer_digest IS NULL FROM quest_offer_for_run('{visitor}', '{draft}')") == "t"
    assert query(f"SELECT outcome FROM issue_next_quest('{visitor}','{draft}','old',decode('{visitor_offer}','hex'))") == "offer_changed"
    inventory = json.loads(query(f"SELECT quest_inventory('test', '{draft}', '{visitor}')"))
    assert inventory["validMissionsNow"] == 0 and inventory["excludedSlots"] == {"course_paused": 1}
    replay = assert_code("POST", run, {"offerToken": offered["offerToken"]}, 200,
                         **{"Idempotency-Key": "cms-accept"})["quest"]
    stable_fields = ("issueId", "action", "stateVersion", "deadlineAt")
    assert [replay[field] for field in stable_fields] == [issue[field] for field in stable_fields]
    assert query(f"SELECT started_at FROM quest_issues WHERE issue_id = '{issue['issueId']}'") == started
    assert assert_code("GET", "/api/quests/" + issue["issueId"], None, 200)["deadlineAt"] == issue["deadlineAt"]
    assert_code("POST", "/api/quests/" + issue["issueId"] + "/capture-sessions", None, 201,
                **{"Idempotency-Key": "cms-paused-course-capture"})
    assert_code("PATCH", pause, {**change, "paused": False, "version": 2}, 200)
    assert query(f"SELECT encode(offer_digest, 'hex') FROM quest_offer_for_run('{visitor}', '{draft}')") != visitor_offer
    assert query(f"SELECT count(*) FROM course_availability_audit WHERE run_id = '{draft}'") == "2"
    query(f"DELETE FROM account_roles WHERE account_id = '{player}' AND role = 'quest_publisher'")
    assert_code("GET", detail, None, 403)
    print("퀘스트 CMS 초안 작성·수정·폐기, 미리보기 검수·재전송, 게시·중지·재개와 참가자의 이전 발급 보존을 확인했습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
