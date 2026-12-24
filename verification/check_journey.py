"""Open the participant pages before joining, after joining, with a missed place and after finishing a course."""
import json
import re

from check_web_oidc import HOST, ORIGIN


def check_journey(request, query, fixture_id, area):
    run, program, places = area["course"]["runId"], area["program"]["id"], len(area["places"])

    def call(method, path, cookie=""):
        status, headers, body = request(method, path, body="{}" if method == "POST" else None, header_pairs=True,
                                        Host=HOST, Origin=ORIGIN, Cookie=cookie, **{"Content-Type": "application/json"})
        return status, body.replace("<!-- -->", ""), next((v.split(";", 1)[0] for k, v in headers if k.lower() == "set-cookie"), "")

    status, intro, _ = call("GET", "/runs/" + run)
    assert status == 200 and area["program"]["name"] in intro and "참가하기" in intro and "미션 수락" not in intro
    assert call("GET", "/runs/" + fixture_id("morning"))[0] == 307  # a closed course still asks for a sign-in
    # A visitor's record page says a course starts without signing up (the words of 2026-12-07's sign-up screens).
    assert "가입하지 않고도 코스에 참가할 수 있고" in call("GET", "/account")[1]
    assert json.loads(call("GET", "/api/me/next")[1])["label"] == "코스 보기"
    before = set(query("SELECT account_id FROM accounts").split())
    cookie = call("POST", "/api/programs/" + program + "/join")[2]
    account = (set(query("SELECT account_id FROM accounts").split()) - before).pop()
    assert call("GET", "/runs/" + fixture_id("morning"), cookie)[0] == 404
    assert "미션 수락" in call("GET", "/runs/" + run, cookie)[1]
    ahead = json.loads(call("GET", "/api/me/next", cookie)[1])
    assert ahead["href"] == "/runs/" + run and ahead["label"] == "다음 미션 보기" and len(ahead["spots"]) == places

    query(f"""INSERT INTO quest_issues (program_id, participation_id, run_id, quest_identity_id, definition_id, published_copy, started_at, deadline_at, state)
      SELECT program_id, participation_id, run_id, quest_identity_id, definition_id, '시험', now() - interval '1 hour', now() - interval '30 minutes',
        CASE position WHEN 1 THEN 'expired' ELSE 'approved' END
      FROM program_participations JOIN course_runs USING (program_id) JOIN course_slots USING (run_id) JOIN quest_definitions USING (definition_id)
      WHERE account_id = '{account}' AND run_id = '{run}'""")
    assert "미션 수락" in call("GET", "/runs/" + run, cookie)[1]
    query(f"""INSERT INTO quest_missed_attempts SELECT issue_id, run_id, definition_id, published_copy, started_at, deadline_at
      FROM quest_issues JOIN program_participations USING (participation_id) WHERE account_id = '{account}' AND state = 'expired'""")
    page = call("GET", "/runs/" + run, cookie)[1]
    assert "남은 미션 없음" in page and f"{places - 1}곳을 찾았습니다. 1곳은 놓쳤습니다." in page and "코스 완주" not in page
    assert "다음 미션 보기" not in call("GET", "/", cookie)[1]
    query(f"UPDATE quest_issues SET state = 'approved' FROM program_participations p WHERE p.participation_id = quest_issues.participation_id AND account_id = '{account}'")
    assert json.loads(call("GET", "/api/me/next", cookie)[1])["href"] != "/runs/" + run
    # The map opened from a course leads back to that course.
    assert json.loads(call("GET", "/api/me/next?run=" + run, cookie)[1])["href"] == "/runs/" + run
    assert "코스 완주" in call("GET", "/runs/" + run, cookie)[1] and "시내 도장" in call("GET", "/runs/" + run, cookie)[1]
    record = call("GET", "/account", cookie)[1]
    assert "장소 도감" in record and "동네 도장 1 / 9" in record
    assert "로그아웃하면 지금 기록을 다시 열 수 없습니다." in record and 'href="/admin"' not in record
    code = re.search(r"with=([0-9a-f]{12})", call("GET", "/runs/" + run, cookie)[1])[1]
    assert call("POST", "/api/runs/" + run + "/race?with=" + code)[0] == 401
    shown = call("GET", "/runs/" + run + "?with=" + code)[1]
    assert "서로의 찾은 수와 시간을 봅니다." in shown and "시작 전" in shown and account not in shown
    friend = call("POST", "/api/programs/" + program + "/join")[2]
    assert "시작 전" not in call("GET", "/runs/" + run, friend)[1]
    assert call("POST", "/api/runs/" + run + "/race?with=" + code, friend)[0] == 200 and call("POST", "/api/runs/" + run + "/race?with=nothing", friend)[0] == 400
    for player in (cookie, friend):
        assert call("GET", "/runs/" + run, player)[1].count("<strong>시작 전</strong>") == 2
    own = re.search(r"with=([0-9a-f]{12})", call("GET", "/runs/" + run, friend)[1])[1]
    assert account not in call("GET", "/runs/" + run, friend)[1] and code not in call("GET", "/runs/" + run, friend)[1]
    # Someone outside the first 20 still sees herself and her own link.
    query(f"""INSERT INTO account_credentials (account_id, nickname, password_hash, recovery_digest) SELECT account_id, '힣힣', 's1.a.b', sha256('x')
      FROM race_friends JOIN program_participations ON participation_id = guest_id;
      WITH others AS (INSERT INTO accounts SELECT gen_random_uuid() FROM generate_series(1, 20) RETURNING account_id),
      joined AS (INSERT INTO program_participations (program_id, account_id) SELECT '{program}', account_id FROM others RETURNING participation_id)
      INSERT INTO race_friends (host_id, guest_id) SELECT host_id, joined.participation_id FROM race_friends CROSS JOIN joined""")
    crowded = call("GET", "/runs/" + run, friend)[1]
    assert crowded.count("<strong>시작 전</strong>") == 21 and " (나)" in crowded and own in crowded
    query("UPDATE accounts SET closed_at = now() WHERE account_id = (SELECT account_id FROM account_credentials WHERE nickname = '힣힣')")
    assert query("SELECT count(*) FROM race_friends") == "20"
    query("DELETE FROM race_friends")
    assert call("POST", "/api/runs/" + run + "/race?with=" + own, cookie)[0] == 200, "the link of a closed account leads nowhere"
    assert query("SELECT count(*) FROM race_friends") == "0" and "<strong>시작 전</strong>" not in call("GET", "/runs/" + run, cookie)[1]
    print("참가 전 코스 소개, 비공개 코스 차단, 놓친 장소와 코스 완주, 친구와 겨루기 화면을 확인했습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
