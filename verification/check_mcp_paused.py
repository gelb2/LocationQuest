"""The participant AI's tools while the game is paused (PAUSE-TODO-PLAN H, src/shared/service.ts): on a second server without
LOCATIONQUEST_FULL_GAME, join_course, accept_mission and submit_photo are not listed and a call is refused with GAME_PAUSED and
nothing written; a token that still holds joining and play acts with reading and personal courses only; find_courses lists the
account's own personal courses and no public course; the 401 answer has no sign-up link.
정본: [권한과 도구](../USER-LLM-CANON.md#권한과-도구)"""
from contextlib import closing
from hashlib import sha256
from http.client import HTTPConnection
import json
from secrets import token_urlsafe
import socket
import subprocess
import time

from check_web_oidc import ORIGIN
from mcp_refusal import shown

RPC = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream"}
FROZEN = {"join_course", "accept_mission", "submit_photo"}


def check_mcp_paused(query, guarded_node, app_env, root):
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
    origin = f"http://127.0.0.1:{port}"
    env = {key: value for key, value in app_env.items() if key != "LOCATIONQUEST_FULL_GAME"}
    env["LOCATIONQUEST_MCP_ORIGIN"] = env["LOCATIONQUEST_LOCAL_ORIGIN"] = origin
    app = subprocess.Popen([*guarded_node, "node_modules/.bin/next", "start", "--hostname", "127.0.0.1", "--port", str(port)],
                           cwd=root, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    # A connection made while the whole game was on: it still holds joining, personal courses and play.
    account = query("INSERT INTO accounts DEFAULT VALUES RETURNING account_id")
    client = "lqc_" + token_urlsafe(24)[:32].ljust(32, "x")
    query(f"INSERT INTO mcp_clients (client_id, client_name, redirect_uris) VALUES ('{client}', 'paused tools host', ARRAY['http://127.0.0.1:1/cb'])")
    token = "lqa_" + token_urlsafe(32)
    query(f"""WITH g AS (INSERT INTO mcp_grants (account_id, client_id, resource, scope)
                VALUES ('{account}', '{client}', '{origin}/mcp', 'quest:read quest:join course:personal quest:play') RETURNING grant_id)
              INSERT INTO mcp_tokens SELECT '\\x{sha256(token.encode()).hexdigest()}', grant_id, 'access', clock_timestamp() + interval '1 hour' FROM g""")

    def rpc(method, params=None, bearer=token):
        query("DELETE FROM request_counts")
        with closing(HTTPConnection("127.0.0.1", port, timeout=20)) as connection:
            connection.request("POST", "/mcp", json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params or {}}),
                               {"Authorization": "Bearer " + bearer, "Origin": origin, **RPC})
            answer = connection.getresponse()
            return answer.status, json.loads(answer.read())

    try:
        for _ in range(100):
            try:
                with closing(HTTPConnection("127.0.0.1", port, timeout=2)) as connection:
                    connection.request("GET", "/api/health")
                    connection.getresponse().read()
                break
            except OSError:
                time.sleep(0.2)
        status, listed = rpc("tools/list")
        names = {tool["name"] for tool in listed["result"]["tools"]}
        assert status == 200 and not names & FROZEN and {"find_courses", "find_places", "create_personal_course", "get_current_quest_brief"} <= names, names
        public = query("SELECT run_id FROM course_runs JOIN programs USING (program_id) WHERE open_join AND paused_at IS NULL LIMIT 1")
        before = query("SELECT (SELECT count(*) FROM program_participations), (SELECT count(*) FROM quest_issues), (SELECT count(*) FROM quest_submissions)")
        for name, arguments in (("join_course", {"courseId": public}), ("accept_mission", {"courseId": public}),
                                ("submit_photo", {"issueId": public, "photo": "AA=="})):
            status, body = rpc("tools/call", {"name": name, "arguments": arguments})
            result = shown(body["result"])
            assert status == 200 and result["isError"] is True and result["structuredContent"]["code"] == "GAME_PAUSED", (name, body)
        assert query("SELECT (SELECT count(*) FROM program_participations), (SELECT count(*) FROM quest_issues), (SELECT count(*) FROM quest_submissions)") == before
        # The public courses are not listed; the account has made none of its own.
        status, body = rpc("tools/call", {"name": "find_courses", "arguments": {}})
        assert status == 200 and shown(body["result"])["structuredContent"]["courses"] == [], body
        status, body = rpc("tools/call", {"name": "get_course", "arguments": {"courseId": public}})
        assert shown(body["result"])["structuredContent"]["code"] == "UNKNOWN_COURSE", body
        # A refused token: the answer points to reconnecting, with no sign-up link.
        status, body = rpc("tools/list", bearer="lqa_" + token_urlsafe(32))
        assert status == 401 and "signup" not in json.dumps(body) and body.get("url", "").endswith("/account/ai"), (status, body)
    finally:
        app.terminate()
        app.wait(timeout=10)
    print("게임을 멈춘 동안 AI 도구: 참가·미션 수락·사진 제출은 목록에 없고 부르면 GAME_PAUSED로 거절하고 아무것도 쓰지 않았으며, "
          "참가·수락 권한이 있는 예전 연결도 읽기·개인 코스로만 움직이고, 코스 찾기는 공개 코스를 주지 않았습니다. 401 답에 회원가입 링크가 없습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
