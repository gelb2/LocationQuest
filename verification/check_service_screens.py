"""The participant site while the game is paused (PRD 서비스 방향, design/UI-CANON.md#서비스-화면): a second server without
LOCATIONQUEST_FULL_GAME shows the city maps and personal courses, closes sign-up, sign-in and the paused screens, and makes the account
when an AI app connects."""
import base64
from contextlib import closing
from hashlib import sha256
import hmac
import html
from http.client import HTTPConnection
import json
import re
from pathlib import Path
from secrets import token_urlsafe
import socket
import subprocess
import time
from urllib.parse import urlencode, urlsplit

from check_web_oidc import HOST, ORIGIN

ROOT = Path(__file__).resolve().parent.parent
CALLBACK = "http://127.0.0.1:49091/callback"
AREA = json.loads((ROOT / "db/places/walk-songjeong.json").read_text())
# The APIs behind the paused screens. verification/check-paused-api.test.mjs holds the same list against every route file.
ANY = "00000000-0000-4000-8000-000000000001"
PAUSED = [("POST", "/api/session/" + name) for name in ("signup", "login", "recover", "nickname", "start")] + [
    ("GET", "/api/session/callback"), ("POST", "/api/programs/join"), ("POST", "/api/programs/" + AREA["program"]["id"] + "/join"),
    ("GET", "/api/runs/" + AREA["course"]["runId"] + "/quests"), ("POST", "/api/runs/" + AREA["course"]["runId"] + "/quests"),
    ("POST", "/api/runs/" + AREA["course"]["runId"] + "/race"), ("GET", "/api/quests/" + ANY),
    *(("POST", "/api/quests/" + ANY + "/" + name) for name in ("expire", "skip", "submissions", "capture-sessions")),
    ("DELETE", "/api/quests/" + ANY + "/capture-sessions/" + ANY), ("PUT", "/api/quests/" + ANY + "/capture-sessions/" + ANY + "/file"),
    ("GET", "/api/rankings"), ("GET", "/api/me/record"), ("POST", "/api/rewards/" + ANY + "/claim"),
    ("POST", "/api/chat/answer"), ("POST", "/api/chat/tools"), ("POST", "/api/check")]


def check_service_screens(query, guarded_node, app_env, validation=None):
    game_checks = None
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
    env = {key: value for key, value in app_env.items() if key != "LOCATIONQUEST_FULL_GAME"}
    env["LOCATIONQUEST_MCP_ORIGIN"] = ORIGIN
    # A model provider that only listens: with a key in the environment, a paused chat must still not reach it.
    model = socket.create_server(("127.0.0.1", 0))
    model.settimeout(0.5)
    env.update(ANTHROPIC_API_KEY="unused-local-fake", ANTHROPIC_BASE_URL=f"http://127.0.0.1:{model.getsockname()[1]}")
    app = subprocess.Popen([*guarded_node, "node_modules/.bin/next", "start", "--hostname", "127.0.0.1", "--port", str(port)],
                           cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    def call(method, path, body=None, cookie="", binary=False, **more):
        headers = {"Host": HOST, "Origin": ORIGIN, "Cookie": cookie, "Content-Type": "application/json", **more}
        with closing(HTTPConnection("127.0.0.1", port, timeout=10)) as client:
            client.request(method, path, None if body is None else json.dumps(body), headers)
            answer = client.getresponse()
            payload = answer.read()
            return answer.status, payload if binary else html.unescape(payload.decode().replace("<!-- -->", "")), answer.getheader("set-cookie") or ""

    stored = Path(app_env["LOCATIONQUEST_LOCAL_FILES"])

    def closed(cookie):
        """Every paused API answers 404 with nothing counted, stored or asked of a model."""
        kept = lambda: (query("SELECT (SELECT count(*) FROM ai_chat_turns), (SELECT coalesce(sum(used), 0) FROM request_counts), "
                              "(SELECT count(*) FROM program_participations), (SELECT count(*) FROM quest_issues)"),
                        sorted((str(path), path.stat().st_mtime_ns) for path in stored.rglob("*")))
        before = kept()
        for method, path in PAUSED:
            body = None if method == "GET" else {"turns": [{"role": "user", "text": "코스 알려줘"}]}
            status, text, _ = call(method, path, body, cookie, **({} if method == "GET" else {"Idempotency-Key": "paused"}))
            assert status == 404 and json.loads(text) == {"code": "NOT_FOUND"}, (method, path, status, text[:200])
        assert kept() == before, "A paused API wrote something"
        try:
            model.accept()
            raise AssertionError("A paused API called the model provider")
        except TimeoutError:
            pass

    try:
        for _ in range(50):
            try:
                call("GET", "/api/health")
                break
            except OSError:
                time.sleep(0.2)
        status, text, _ = call("GET", "/")
        assert status == 200 and '<h1 id="boot-title">LocationQuest</h1>' in text, status
        # The header of the map behind the first screen has its own links; only the first screen's own part is asked.
        boot = text[text.index('<section id="boot"'):text.index('<header class="bar"')]
        # Both modes start from a button only. A link would open one without the choice.
        assert re.findall(r'<(\w+)[^>]*\bdata-entry="(\w+)"[^>]*>([^<]*)', boot) == [("button", "explore", "둘러보기"), ("button", "battle", "아르고스 투입")]
        assert 'class="boot-turn" type="button" data-city="seoul"' in boot and 'data-name="gwangju" data-say="경기도 광주시"' in boot
        assert not re.search(r'href="[^"]*(?:city|battle|operation|view)=', boot), "the first screen links straight into a mode"
        assert 'id="go-home" hidden data-say="메인화면으로 나가기"' in text and 'id="mode-switch"' not in text
        assert not any(f'href="{url}"' in boot for url in ('/account', '/connect', '/game-mode', '/licenses')) and '경기 광주 전투' not in boot
        assert 'Claude·ChatGPT에서 개인 코스 만들기' not in text
        assert call("GET", "/game-map/entry/seoul.webp", binary=True)[0] == 200
        for route in ('/?city=seoul&view=2d', '/?battle=1', '/?light=dusk', '/?clock=13:51', '/?date=12-13'):
            status, linked, _ = call("GET", route)
            # The server still answers with the map page; its script puts the first screen up (check-entry-modes.mjs opens these in a browser).
            # The map page keeps the loading screen's markup inside a <template>; only what the page shows tells it from the home.
            shown = re.sub(r'<template\b.*?</template>', '', linked, flags=re.S)
            assert status == 200 and 'id="boot-title"' not in shown and 'id="scene"' in shown, (route, status)
        status, draft, _ = call("GET", "/game-mode")
        bundle = re.search(r'src="(/game-mode/assets/[^"]+\.js)"', draft)
        assert status == 200 and bundle and "https://" not in draft, status
        assert call("GET", bundle.group(1))[0] == 200 and call("GET", "/game-mode/audio/sounds.json")[0] == 200
        status, guide, _ = call("GET", "/connect")
        assert status == 200 and "Claude·ChatGPT에서 개인 코스 만들기" in guide and "연결하기" in guide
        assert 'href="/signup' not in text and 'href="/login' not in text
        for page in ("/signup", "/login", "/ranking", "/chat", "/check", "/account/join", "/quests/" + AREA["course"]["runId"]):
            status, text, _ = call("GET", page)
            assert status == 404 and "화면을 찾을 수 없습니다" in text, page
        # A course that is not one's own, an old shared address among them, goes to the first screen.
        assert call("GET", "/runs/" + AREA["course"]["runId"])[0] in (303, 307), "a public course opened while paused"
        closed("")

        # The paused participant route leaves the operator's course list and draft APIs available.
        local = urlsplit(env["LOCATIONQUEST_LOCAL_ORIGIN"])
        operator_headers = {"Host": local.netloc, "Origin": local.geturl()}
        status, _, operator_cookie = call("POST", "/api/local-session", **operator_headers,
                                          Authorization="Bearer " + env["LOCATIONQUEST_LOCAL_SECRET"])
        assert status == 200 and operator_cookie
        operator = env["LOCATIONQUEST_LOCAL_ACCOUNT"]
        granted = query(f"""INSERT INTO account_roles VALUES ('{operator}', 'quest_editor')
                             ON CONFLICT DO NOTHING RETURNING role""")
        try:
            editor_cookie = operator_cookie.split(";", 1)[0]
            status, list_html, _ = call("GET", "/admin/quests", cookie=editor_cookie, **operator_headers)
            assert status == 200 and "참가자에게 공개 코스가 닫혀 있습니다." in list_html
            assert 'href="/runs/' not in list_html and 'href="/admin/quests/compose"' in list_html
            assert call("GET", "/admin/quests/compose", cookie=editor_cookie, **operator_headers)[0] == 200
            assert call("GET", "/admin/sights", cookie=editor_cookie, **operator_headers)[0] == 404
        finally:
            if granted:
                query(f"DELETE FROM account_roles WHERE account_id = '{operator}' AND role = 'quest_editor'")

        status, text, _ = call("GET", "/account")
        assert status == 200 and "AI 연결" not in text and "연결하는 방법" in text

        # An AI app connects from a browser with no record: the account and its session are made, and the grant reads and makes personal courses.
        status, body, _ = call("POST", "/api/oauth/register", {"client_name": "멈춤 시험 앱", "redirect_uris": [CALLBACK]})
        assert status == 201, (status, body)
        client = json.loads(body)["client_id"]
        challenge = base64.urlsafe_b64encode(sha256(token_urlsafe(48).encode()).digest()).decode().rstrip("=")
        asked = urlencode({"response_type": "code", "client_id": client, "redirect_uri": CALLBACK, "state": "s1",
                           "scope": "quest:read quest:join course:personal quest:play", "resource": ORIGIN + "/mcp",
                           "code_challenge": challenge, "code_challenge_method": "S256"})
        status, text, _ = call("GET", "/account/connect?" + asked)
        assert status == 200 and "멈춤 시험 앱" in text and "새로 만들고" in text and "나만 보는 코스 만들기" in text
        assert "코스 참가" not in text and "미션 수락" not in text and "로그인" not in text
        accounts = int(query("SELECT count(*) FROM accounts"))
        status, body, cookie = call("POST", "/api/oauth/consent", {"query": asked, "allow": True, "scopes": ["course:personal", "quest:join"]})
        assert status == 200 and json.loads(body)["redirect"].startswith(CALLBACK + "?code="), (status, body)
        assert int(query("SELECT count(*) FROM accounts")) == accounts + 1
        assert query(f"SELECT scope FROM mcp_grants JOIN mcp_clients USING (client_id) WHERE client_name = '멈춤 시험 앱'") == "quest:read course:personal"
        session = cookie.split(";", 1)[0]
        closed(session)
        status, text, _ = call("GET", "/account", cookie=session)
        assert status == 200 and "멈춤 시험 앱" in text and "아직 만든 코스가 없습니다" in text and "로그아웃" in text
        assert call("GET", "/api/me/photos", cookie=session)[0] == 200
        assert call("DELETE", "/api/me/ai-history", cookie=session)[0] == 200
        # The connect answer is a public address, so the accounts it makes are counted by network like every other start (`join`): with the
        # hour's count used up the next one is refused and nothing is made. [보안 시험 기록](../records/SECURITY-PROBE-20261213.md)
        bucket = hmac.new(app_env["LOCATIONQUEST_OFFER_KEY"].encode(), b"limit:join:203.0.113.77", sha256).hexdigest()
        query(f"INSERT INTO request_counts VALUES ('\\x{bucket}', clock_timestamp() + interval '1 hour', 3000) "
              "ON CONFLICT (bucket) DO UPDATE SET used = 3000, ends_at = excluded.ends_at")
        accounts = query("SELECT count(*) FROM accounts")
        status, body, _ = call("POST", "/api/oauth/consent", {"query": asked, "allow": True}, **{"X-Forwarded-For": "203.0.113.77"})
        assert status == 429 and json.loads(body)["code"] == "TOO_MANY_REQUESTS", (status, body)
        assert query("SELECT count(*) FROM accounts") == accounts
        if validation:
            # The public "/" is the map here. The other server has LOCATIONQUEST_FULL_GAME and serves quests.
            from cheat.run import run_on_server
            game_checks = run_on_server(f"http://127.0.0.1:{port}", Path(validation))
    finally:
        app.terminate()
        app.wait(timeout=10)
        model.close()
    print(f"게임을 멈춘 화면이 두 도시 지도와 내 코스를 보이고, 회원가입·로그인·멈춘 화면과 API {len(PAUSED)}개를 외부 모델 호출·저장 없이 닫으며, AI 앱 연결에서 기록을 만들고 읽기·개인 코스만 허락했습니다.")
    return game_checks


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
