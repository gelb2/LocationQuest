"""The connect screen's sign-ins, anonymous-account notice and permission switches, and the screens of a personal course: its mark,
no race or course ranking, My records' list and the ranking note. 정본: [연결 화면과 내 기록](../USER-LLM-CANON.md#연결-화면과-내-기록) ·
[개인 코스](../QUEST-COURSE-CANON.md#코스-정책)"""
import base64
from hashlib import sha256
import html
import json
from pathlib import Path
from secrets import token_urlsafe
from urllib.parse import quote, urlencode

from check_web_oidc import HOST, ORIGIN

ROOT = Path(__file__).resolve().parent.parent
CALLBACK = "http://127.0.0.1:49092/callback"
RPC = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream"}


def check_personal_screens(request, query, origin, cookie, local_account, cookie_host=None, mcp_host=None):
    """`cookie` signs in at `cookie_host` (the test sign-in's address when None); MCP and its authorization answer at `mcp_host`."""
    def at(host):
        return {"Host": host} if host else {}

    def page(path, who, host=HOST):
        status, _, text = request("GET", path, Cookie=who, **at(host))
        return status, html.unescape(text.replace("<!-- -->", ""))

    area = json.loads((ROOT / "db/places/gyeongan.json").read_text())
    status, headers, _ = request("POST", f"/api/programs/{area['program']['id']}/join", body="{}", header_pairs=True,
                                 Host=HOST, Origin=ORIGIN, **{"Content-Type": "application/json"})
    anonymous = next(value.split(";", 1)[0] for name, value in headers if name.lower() == "set-cookie")
    account = query("SELECT account_id FROM program_participations ORDER BY registered_at DESC NULLS LAST LIMIT 1")

    # The connect screen: a request for reading, joining and personal courses.
    status, _, body = request("POST", "/api/oauth/register", json.dumps({"client_name": "개인 코스 화면 앱", "redirect_uris": [CALLBACK]}),
                              **at(mcp_host), **{"Content-Type": "application/json"})
    client = json.loads(body)["client_id"]
    challenge = base64.urlsafe_b64encode(sha256(token_urlsafe(48).encode()).digest()).decode().rstrip("=")
    connect = urlencode({"response_type": "code", "client_id": client, "redirect_uri": CALLBACK, "state": "p1", "scope": "quest:read quest:join course:personal",
                         "resource": origin + "/mcp", "code_challenge": challenge, "code_challenge_method": "S256"})
    status, text = page("/account/connect?" + connect, cookie, cookie_host)
    assert status == 200 and "연결하기" in text and text.count('type="checkbox"') == 3, text[-1500:]
    assert all(name in text for name in ("읽기: 진행 중인 미션·공개 코스·내 진행", "코스 참가", "나만 보는 코스 만들기"))
    status, text = page("/account/connect?" + connect, anonymous)
    assert "휴대폰 게임에서 먼저 회원가입한 뒤 연결하세요" in text and "연결하기" not in text and "닉네임" in text
    # The server refuses the approval too, with the same words: the screen is not the only lock. The approval answers only at the MCP
    # address, where `cookie` is the signed-in account, and the anonymous session above belongs to the web address. So for one request
    # the signed-in account is made anonymous: its nickname, SNS and other sign-ins are set aside and put back.
    owner = f"account_id = '{local_account}'"
    # Generated columns are left out when the rows go back.
    stored = {table: query(f"""SELECT string_agg(column_name, ', ' ORDER BY ordinal_position) FROM information_schema.columns
                               WHERE table_schema = 'public' AND table_name = '{table}' AND is_generated = 'NEVER'""")
              for table in ("account_credentials", "participant_web_identities", "participant_web_sessions")}
    query(f"""CREATE TABLE kept_credentials AS SELECT * FROM account_credentials WHERE {owner};
              CREATE TABLE kept_identities AS SELECT * FROM participant_web_identities WHERE {owner} AND issuer <> 'anonymous';
              CREATE TABLE kept_sessions AS SELECT * FROM participant_web_sessions WHERE {owner} AND issuer <> 'anonymous';
              CREATE TABLE kept_sns AS SELECT account_id, sns_ids FROM accounts WHERE {owner};
              DELETE FROM account_credentials WHERE {owner}; DELETE FROM participant_web_identities WHERE {owner} AND issuer <> 'anonymous';
              UPDATE accounts SET sns_ids = '{{}}' WHERE {owner}""")
    try:
        status, _, body = request("POST", "/api/oauth/consent", json.dumps({"query": connect, "allow": True}), Cookie=cookie, Origin=origin,
                                  **at(mcp_host), **{"Content-Type": "application/json"})
    finally:
        query(f"""INSERT INTO account_credentials ({stored["account_credentials"]}) SELECT {stored["account_credentials"]} FROM kept_credentials;
                  INSERT INTO participant_web_identities ({stored["participant_web_identities"]}) SELECT {stored["participant_web_identities"]} FROM kept_identities;
                  INSERT INTO participant_web_sessions ({stored["participant_web_sessions"]}) SELECT {stored["participant_web_sessions"]} FROM kept_sessions;
                  UPDATE accounts SET sns_ids = kept.sns_ids FROM kept_sns kept WHERE accounts.account_id = kept.account_id;
                  DROP TABLE kept_credentials, kept_identities, kept_sessions, kept_sns""")
    assert status == 403 and json.loads(body) == {"code": "SIGNUP_REQUIRED",
                                                 "message": "휴대폰 게임에서 먼저 회원가입한 뒤 연결하세요. 가입했으면 그 닉네임으로 로그인합니다."}, body
    status, text = page("/account/connect?" + connect, "")
    assert "로그인한 뒤 연결합니다" in text and "로 로그인" in text and "/api/session/start?next=" + quote("/account/connect?" + connect, safe="") in text.replace("&amp;", "&")

    def consent(scopes):
        status, _, body = request("POST", "/api/oauth/consent", json.dumps({"query": connect, "allow": True, "scopes": scopes}), Cookie=cookie,
                                  Origin=origin, **at(mcp_host), **{"Content-Type": "application/json"})
        assert status == 200 and json.loads(body)["redirect"].startswith(CALLBACK + "?code="), body
        return query(f"SELECT scope FROM mcp_grants WHERE client_id = '{client}' ORDER BY created_at DESC LIMIT 1")

    assert consent([]) == "quest:read"
    assert consent(["course:personal"]) == "quest:read course:personal"
    assert consent(["quest:join", "course:personal"]) == "quest:read quest:join course:personal"

    # A personal course of the anonymous account, made through the participant MCP with the first three open places of 경안천 한 바퀴.
    places = query(f"""SELECT string_agg(id::text, ' ' ORDER BY position) FROM (SELECT definition.place_id AS id, slot.position
                         FROM course_slots slot JOIN quest_definitions definition USING (definition_id) JOIN places place USING (place_id)
                         WHERE slot.run_id = '{area['course']['runId']}' AND place.status = 'active' ORDER BY slot.position LIMIT 3) first""").split()
    token = "lqa_" + token_urlsafe(32)
    query(f"""WITH g AS (INSERT INTO mcp_grants (account_id, client_id, resource, scope) VALUES ('{account}', '{client}', '{origin}/mcp', 'quest:read course:personal')
                RETURNING grant_id)
              INSERT INTO mcp_tokens SELECT '\\x{sha256(token.encode()).hexdigest()}', grant_id, 'access', clock_timestamp() + interval '1 hour' FROM g""")
    status, _, body = request("POST", "/mcp", json.dumps({"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {
        "name": "create_personal_course", "arguments": {"stops": [{"placeId": place} for place in places]}}}), Authorization="Bearer " + token, **at(mcp_host), **RPC)
    made = json.loads(body)["result"]["structuredContent"]
    assert made["outcome"] == "created", made
    run, name = made["runId"], made["name"]

    status, text = page("/runs/" + run, anonymous)
    assert status == 200 and name in text and "AI로 만든 개인 코스" in text and "개인 코스 화면 앱" in text
    assert "나만 보는 코스라 순위, 동네 도장, 겨루기에 넣지 않습니다." in text and "친구와 겨루기" not in text and "코스 순위" not in text
    status, text = page("/runs/" + area["course"]["runId"], anonymous)
    assert "친구와 겨루기" in text and "AI로 만든 개인 코스" not in text, "a public course keeps its race"
    status, text = page("/account", anonymous)
    assert "내 코스" in text and name in text and "개인 코스 화면 앱에서" in text and "0 / 3곳" in text
    status, text = page("/ranking", anonymous)
    assert "AI로 만든 개인 코스에서 찾은 곳은 넣지 않습니다." in text
    assert "AI로 만든 개인 코스에서" not in page("/ranking", cookie, cookie_host)[1], "only a reader with personal courses gets the note"
    status, text = page("/", anonymous)
    assert name in text and "AI로 만든 개인 코스" in text
    assert [course["runId"] for course in json.loads(request("GET", "/api/me/personal-courses", Host=HOST, Cookie=anonymous)[2])["courses"]] == [run]

    query(f"""DELETE FROM mcp_tokens WHERE grant_id IN (SELECT grant_id FROM mcp_grants WHERE client_id = '{client}');
              DELETE FROM mcp_codes WHERE grant_id IN (SELECT grant_id FROM mcp_grants WHERE client_id = '{client}');
              DELETE FROM mcp_grants WHERE client_id = '{client}'""")
    print("연결 화면: 닉네임·SNS 로그인과 같은 질의로 돌아오기, 익명 계정 안내, 참가·개인 코스 스위치가 승인 범위를 정함. "
          "개인 코스: 코스 화면 표지와 안내, 겨루기·코스 순위 없음, 내 기록의 내 코스, 순위 화면 안내, 첫 화면 카드 표지")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
