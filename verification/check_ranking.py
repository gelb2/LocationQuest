"""Compare rankings and personal records with approved photos on known Korean dates."""
import json

from check_web_oidc import HOST, ORIGIN


def check_ranking(request, query, fixture_id, area, operator_cookie):
    run, program = area["course"]["runId"], area["program"]["id"]

    def call(method, path, cookie=""):
        status, headers, body = request(method, path, body="{}" if method == "POST" else None, header_pairs=True,
                                        Host=HOST, Origin=ORIGIN, Cookie=cookie, **{"Content-Type": "application/json"})
        return status, json.loads(body), next((v.split(";", 1)[0] for k, v in headers if k.lower() == "set-cookie"), "")

    def join():
        before = set(query("SELECT account_id FROM accounts").split())
        cookie = call("POST", "/api/programs/" + program + "/join")[2]
        return cookie, (set(query("SELECT account_id FROM accounts").split()) - before).pop()

    def finish(account, days_ago):
        """One approved photo per entry, taken on that Korean day at 00:30 so UTC would name the day before."""
        for position, days in enumerate(days_ago, 1):
            query(f"""WITH taken AS (
              SELECT (date_trunc('day', clock_timestamp() AT TIME ZONE 'Asia/Seoul') - interval '{days} days' + interval '30 minutes') AT TIME ZONE 'Asia/Seoul' AS at
            ), issue AS (
              INSERT INTO quest_issues (program_id, participation_id, run_id, quest_identity_id, definition_id, published_copy, started_at, deadline_at, state)
              SELECT program_id, participation_id, run_id, quest_identity_id, definition_id, '시험', at - interval '10 minutes', at + interval '1 minute', 'approved'
              FROM taken, program_participations JOIN course_runs USING (program_id) JOIN course_slots USING (run_id) JOIN quest_definitions USING (definition_id)
              WHERE account_id = '{account}' AND run_id = '{run}' AND position = {position} RETURNING issue_id
            ), capture AS (
              INSERT INTO capture_sessions (issue_id, created_at, expires_at, state) SELECT issue_id, at, at, 'consumed' FROM issue, taken RETURNING issue_id, capture_session_id
            ) INSERT INTO quest_submissions (issue_id, capture_session_id, attempt_no, request_key, request_digest, accepted_at, status)
              SELECT issue_id, capture_session_id, 1, 'k', sha256('k'), at, 'approved' FROM capture, taken""")

    first, first_id = join()
    second, second_id = join()
    places = len(area["places"])
    finish(first_id, [1, 2, 3, 6, 6, 7, 9, 10][:places])
    finish(second_id, [5, 5, 4, 4, 3][:places])
    query(f"INSERT INTO account_credentials (account_id, nickname, password_hash, recovery_digest) VALUES ('{first_id}', '순위시험', 'x', sha256('x'))")

    status, body, _ = call("GET", "/api/rankings?course=" + run, second)
    entries = body["entries"]
    assert status == 200 and entries[0] == {"rank": 1, "name": "순위시험", "done": places, "me": False}
    assert entries[1]["me"] and entries[1]["done"] == 5 and entries[1]["name"].startswith("참가자 ") and len(entries[1]["name"]) == 8
    assert first_id not in json.dumps(body) and second_id not in json.dumps(body)
    assert [entry["done"] for entry in call("GET", "/api/rankings")[1]["entries"]][:2] == [places, 5]
    closed = "/api/rankings?course=" + fixture_id("morning")
    assert call("GET", closed, first)[0] == call("GET", closed)[0] == 404 and call("GET", "/api/rankings?course=1")[0] == 400

    assert call("GET", "/api/me/record")[0] == 401
    record = call("GET", "/api/me/record", first)[1]
    assert (record["done"], record["courses"], record["averageSeconds"]) == (places, 1, 600), record
    assert (record["currentStreak"], record["bestStreak"], len(record["days"])) == (3, 3, 7), record
    stale = call("GET", "/api/me/record", second)[1]
    assert (stale["courses"], stale["currentStreak"], stale["bestStreak"]) == (0, 0, 3), stale
    empty = call("GET", "/api/me/record", join()[0])[1]
    assert empty == {"done": 0, "courses": 0, "averageSeconds": None, "currentStreak": 0, "bestStreak": 0, "days": []}

    def outcomes():
        status, _, text = request("GET", "/api/admin/place-outcomes", Cookie=operator_cookie)
        return status, json.loads(text)

    admin = "(md5('player')::uuid, 'place_admin')"
    query(f"DELETE FROM account_roles WHERE (account_id, role) = {admin}")
    assert outcomes()[0] == 403
    query(f"INSERT INTO account_roles VALUES {admin}")
    status, report = outcomes()
    assert status == 200 and request("GET", "/api/admin/place-outcomes")[0] == 401
    for item in report["places"]:
        counts = query(f"""SELECT count(*), count(*) FILTER (WHERE state = 'approved') FROM quest_issues JOIN quest_definitions USING (definition_id)
                           WHERE place_id = '{item["id"]}' AND started_at > now() - interval '30 days'""")
        assert counts == f"{item['issued']}|{item['approved']}", item
    assert any(item["outsideRadius"] == 1 and item["distanceMeters"] >= 16 for item in report["places"])

    # A new edition of the course lists the same missions, so finished ones stay finished.
    edition = fixture_id("next edition")
    query(f"INSERT INTO course_runs (run_id, program_id, course_version) VALUES ('{edition}', '{program}', 99);"
          f"INSERT INTO course_slots SELECT '{edition}', position, definition_id FROM course_slots WHERE run_id = '{run}'")
    assert call("GET", "/api/rankings?course=" + edition, second)[1] == body
    assert call("GET", "/api/me/record", first)[1]["courses"] == 1
    home = request("GET", "/", Host=HOST, Cookie=first)[2].replace("<!-- -->", "")
    assert home.count(f'value="{places}"') == 2, "both editions show the finished places"
    query(f"DELETE FROM course_slots WHERE run_id = '{edition}'; DELETE FROM course_runs WHERE run_id = '{edition}'")
    print("코스별·전체 순위, 익명 이름, 비공개 코스의 접근과 한국 날짜 기준 연속 기록, 장소별 결과를 확인했습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
