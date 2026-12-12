"""Publish the terms, then ask, agree, withdraw and close an account as a participant."""
from contextlib import closing
from http.client import HTTPConnection
import json
from pathlib import Path
import socket
import subprocess
import time

from check_web_oidc import HOST, ORIGIN

ROOT = Path(__file__).resolve().parent.parent
AREA = json.loads((ROOT / "db/places/walk-songjeong.json").read_text())
PROVIDER = {"LOCATIONQUEST_PROVIDER_NAME": "시험 사업자", "LOCATIONQUEST_PROVIDER_ADDRESS": "시험 주소", "LOCATIONQUEST_PROVIDER_PHONE": "시험 전화",
            "LOCATIONQUEST_PROVIDER_EMAIL": "test@example.invalid", "LOCATIONQUEST_PRIVACY_OFFICER": "시험 책임자", "LOCATIONQUEST_TERMS_DATE": "2026-12-05"}


def check_own_data(request, query, inspect, photo, storage, guarded_node, app_env, operator_cookie, access_cookie):
    for page in ("/privacy", "/location-terms"):
        assert request("GET", page, Host=HOST)[0] == 404
    assert "이용약관" not in request("GET", "/", Host=HOST)[2]
    # An operator page leaves one row with the place it was opened from. A participant page leaves none.
    query("UPDATE operator_access SET opened_at = now() - interval '366 days'; SELECT remove_expired_sessions(0)")
    for page in ("/admin/submissions", "/account"):
        assert request("GET", page, Cookie=operator_cookie, **{"X-Forwarded-For": "203.0.113.7"})[0] == 200
    assert query("SELECT string_agg(page || ' ' || network, ',') FROM operator_access") == "/admin/submissions 203.0.113.7"
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
    app = subprocess.Popen([*guarded_node, "node_modules/.bin/next", "start", "--hostname", "127.0.0.1", "--port", str(port)],
                           cwd=ROOT, env={**app_env, **PROVIDER, "LOCATIONQUEST_LEGAL_PAGES": "on"}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    def call(method, path, body=None, cookie="", key=""):
        raw = isinstance(body, bytes)
        # The second server signs the site access cookie with the same key and reads the same database: the first server's cookie opens it.
        headers = {"Host": HOST, "Origin": ORIGIN, "Cookie": "; ".join(filter(None, (access_cookie, cookie))), "Content-Type": "image/jpeg" if raw else "application/json"}
        with closing(HTTPConnection("127.0.0.1", port, timeout=5)) as client:
            client.request(method, path, body if raw or body is None else json.dumps(body), {**headers, **({"Idempotency-Key": key} if key else {})})
            answer = client.getresponse()
            return answer.status, answer.read().decode().replace("<!-- -->", ""), answer.getheader("set-cookie") or ""

    try:
        for _ in range(50):
            try:
                call("GET", "/api/health")
                break
            except OSError:
                time.sleep(0.2)
        for page in ("/privacy", "/location-terms"):
            status, text, _ = call("GET", page)
            assert status == 200 and all(value in text for value in PROVIDER.values()), page
        assert 'href="/privacy"' in call("GET", "/")[1]
        cookie = call("POST", "/api/programs/" + AREA["program"]["id"] + "/join", {})[2].split(";", 1)[0]
        assert call("POST", "/api/session/nickname", {"nickname": "떠날사람", "password": "leaving-soon-1"}, cookie)[0] == 201

        def shoot(n, question):
            """Finish the next mission at its point. Returns its distance and whether the use was recorded."""
            base = "/api/runs/" + AREA["course"]["runId"] + "/quests"
            offer = json.loads(call("GET", base, cookie=cookie)[1])["offer"]
            quest = json.loads(call("POST", base, {"offerToken": offer["offerToken"]}, cookie, f"own-{n}")[1])["quest"]
            path = "/api/quests/" + quest["issueId"]
            assert ("동의하고 카메라 열기" in call("GET", "/quests/" + quest["issueId"], cookie=cookie)[1]) == question
            query("UPDATE capture_sessions SET created_at = created_at - interval '2 hours' WHERE state = 'consumed'")
            capture = json.loads(call("POST", path + "/capture-sessions", cookie=cookie, key=f"own-c{n}")[1])
            assert call("PUT", capture["uploadPath"], photo(7000 + n), cookie)[0] == 204
            spot = {"latitude": quest["spot"]["latitude"] + 3 / 111_195, "longitude": quest["spot"]["longitude"], "accuracy": 8}
            assert call("POST", path + "/submissions", {"sessionId": capture["sessionId"], "location": spot}, cookie, f"own-s{n}")[0] == 201
            while inspect()["ready"]:
                pass
            return capture["sessionId"], quest["issueId"]

        kept = lambda session: query(f"SELECT round(distance_m), located_at IS NOT NULL FROM capture_sessions WHERE capture_session_id = '{session}'")
        state = lambda issue: query(f"SELECT state FROM quest_issues WHERE issue_id = '{issue}'")
        data = "/account/data"
        signed_in = "SELECT round(extract(epoch FROM expires_at - now()) / 86400) FROM participant_web_sessions JOIN account_credentials USING (account_id) WHERE nickname = '떠날사람'"
        query("UPDATE participant_web_sessions SET expires_at = now() + interval '2 days' FROM account_credentials credential WHERE credential.account_id = participant_web_sessions.account_id AND nickname = '떠날사람'")
        silent, waiting = shoot(1, True)
        assert query(signed_in) == "90", "A participant who keeps playing was signed out"
        assert (kept(silent), state(waiting)) == ("|f", "in_review")
        assert call("PUT", "/api/me/location", {"agreed": "yes"}, cookie)[0] == 400
        assert call("PUT", "/api/me/location", {"agreed": True}, cookie)[0] == 200
        first, done = shoot(2, False)
        assert (kept(first), state(done)) == ("3|t", "approved") and "위치를 확인한 기록 1건" in call("GET", data, cookie=cookie)[1]
        assert call("PUT", "/api/me/location", {"agreed": False}, cookie)[0] == 200
        assert (kept(first), state(done)) == ("|f", "approved") and "위치를 확인한 기록 0건" in call("GET", data, cookie=cookie)[1]
        refused, _ = shoot(3, False)
        assert kept(refused) == "|f"

        # A decided photo loses its distance after 30 days, a waiting one keeps it, and older rows are left alone.
        aged = lambda session, age, distance="3": query(f"""UPDATE capture_sessions SET distance_m = {distance}, accuracy_m = {distance},
          located_at = {f"now() - interval '{age}'" if age else 'NULL'} WHERE capture_session_id = '{session}'""")
        for age, distance, expected in (("29 days", "3", "3|t"), ("31 days", "3", "|t"), (None, "3", "3|f"), ("5 months", "NULL", "|t"), ("7 months", "NULL", "|f")):
            aged(first, age, distance)
            query("SELECT remove_expired_sessions(0)")
            assert kept(first) == expected, (age, kept(first))
        aged(silent, "31 days")
        query("SELECT remove_expired_sessions(0)")
        assert kept(silent) == "3|t"

        ranked = lambda: "떠날사람" in call("GET", "/api/rankings?course=" + AREA["course"]["runId"])[1]
        account = query("SELECT account_id FROM account_credentials WHERE nickname = '떠날사람'")
        files = [storage / key for key in query(f"""SELECT object_key FROM program_participations JOIN quest_issues USING (participation_id)
          JOIN quest_submissions USING (issue_id) JOIN evidence_files USING (submission_id) WHERE account_id = '{account}'""").split()]
        assert ranked() and len(files) == 3 and all(path.exists() for path in files)
        query(f"INSERT INTO account_roles VALUES ('{account}', 'quest_reviewer')")
        status, text, _ = call("DELETE", "/api/me", cookie=cookie)
        assert (status, json.loads(text)["code"]) == (409, "OPERATOR") and all(path.exists() for path in files)
        query(f"DELETE FROM account_roles WHERE account_id = '{account}'")
        base = "/api/runs/" + AREA["course"]["runId"] + "/quests"
        offer = json.loads(call("GET", base, cookie=cookie)[1])["offer"]
        last = json.loads(call("POST", base, {"offerToken": offer["offerToken"]}, cookie, "own-last")[1])["quest"]["issueId"]
        capture = json.loads(call("POST", f"/api/quests/{last}/capture-sessions", cookie=cookie, key="own-last")[1])["sessionId"]
        assert call("DELETE", "/api/me", cookie=cookie)[0] == 200
        # Requests that were already on their way when the account closed.
        assert query(f"""SELECT outcome FROM finalize_evidence('{account}', '{last}', '{capture}', 'late', sha256('late'),
          (SELECT object_key FROM capture_sessions WHERE capture_session_id = '{capture}'), 'late', sha256('late'), 1, 'image/jpeg')""") == "state_changed"
        assert query(f"""SELECT link_sns('{account}', 'google', 'https://accounts.google.com', 'late'),
          register_nickname('{account}', '늦은이름', 's1.a.b', sha256('late'))""") == "not_found|not_found"
        assert not ranked() and not any(path.exists() for path in files) and call("GET", "/api/me/record", cookie=cookie)[0] == 401
        assert query(f"""SELECT count(*) FILTER (WHERE state = 'approved'), count(distance_m), count(located_at), (SELECT count(*) FROM account_credentials WHERE account_id = '{account}'),
          (SELECT count(*) FROM participant_web_identities WHERE account_id = '{account}') FROM program_participations JOIN quest_issues USING (participation_id)
          JOIN capture_sessions USING (issue_id) WHERE account_id = '{account}'""".replace("WHERE state =", "WHERE quest_issues.state =")) == "1|0|0|0|0"
        print("위치 확인에 답하기 전과 거절한 뒤에는 거리를 저장하지 않았습니다. 30일·6개월 보관, 동의 철회, 계정과 사진 삭제, 운영 화면 접속 기록을 확인했습니다.")
    finally:
        app.terminate()
        app.wait(timeout=8)
