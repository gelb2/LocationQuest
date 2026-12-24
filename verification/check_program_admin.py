"""Verify program registration and the enrollment boundary through the BFF."""
import json


def check_program_admin(request, query, origin, cookie, fixture_id):
    player, program, run = map(fixture_id, ("player", "program admin fixture", "program admin run"))
    label = "경안천 운영 시험"
    path = "/api/admin/programs"
    membership = path + "/" + program + "/participants"

    def send(url, data, expected, site=origin):
        status, _, body = request("POST", url, Origin=site, Cookie=cookie, body=json.dumps(data),
                                  **{"Content-Type": "application/json"})
        assert status == expected, (status, body)
        return json.loads(body)

    inputs = {"id": program, "name": label}
    send(path, inputs, 403)
    assert request("GET", "/admin/programs", Cookie=cookie)[0] == 404
    query(f"INSERT INTO account_roles VALUES ('{player}', 'quest_publisher')")
    send(path, inputs, 403, site="http://outside.invalid")
    assert send(path, inputs, 201)["programId"] == program
    assert send(path, inputs, 200)["programId"] == program
    send(path, {**inputs, "name": "다른 프로그램"}, 409)
    assert query(f"SELECT name, created_by = '{player}', created_at IS NOT NULL FROM programs WHERE program_id = '{program}'") == label + "|t|t"

    query(f"""INSERT INTO course_runs (run_id, program_id, course_version) VALUES ('{run}', '{program}', 1);
               INSERT INTO course_slots VALUES ('{run}', 1, md5('definition market')::uuid);""")
    gameplay = "/api/runs/" + run + "/quests"
    assert request("GET", gameplay, Cookie=cookie)[0] == 404
    send(membership, {"accountId": player}, 403)
    query(f"DELETE FROM account_roles WHERE account_id = '{player}' AND role = 'quest_publisher';"
          f"INSERT INTO account_roles VALUES ('{player}', 'super_admin')")
    send(path, inputs, 403)
    send(membership, {"accountId": fixture_id("nonexistent player")}, 404)
    registered = send(membership, {"accountId": player}, 201)["participationId"]
    assert send(membership, {"accountId": player}, 200)["participationId"] == registered
    status, _, html = request("GET", "/admin/programs", Cookie=cookie)
    assert status == 200 and label in html and "참가자 1명" in html
    assert query(f"SELECT registered_by = '{player}', registered_at IS NOT NULL FROM program_participations WHERE participation_id = '{registered}'") == "t|t"
    status, _, body = request("GET", gameplay, Cookie=cookie)
    assert status == 200 and json.loads(body)["outcome"] == "offer"
    query(f"DELETE FROM account_roles WHERE account_id = '{player}' AND role = 'super_admin'")
    print("프로그램 이름과 담당자 기록, 역할별 등록, 참가자 등록 전 발급 차단과 재등록의 단일 행을 확인했습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
