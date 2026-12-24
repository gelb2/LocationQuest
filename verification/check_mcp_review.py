"""What the MCP technical review left, on the disposable app: output schemas, tool failures that reach the host as one line and are
recorded, ChatGPT's challenge in a tool result, check_plan's handle bound to the account, and a request in the 2026-07-28 shape that a
host speaking both versions falls back from.
정본: [보안·호환 규칙](../USER-LLM-CANON.md#보안호환-규칙)"""
from mcp_refusal import shown
import base64
from hashlib import sha256
import hmac
import json
from secrets import token_urlsafe
import time

RPC = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream"}
MODERN = "2026-07-28"


def check_mcp_review(request, query, origin, run_id, offer_key, web_role):
    program_id = query(f"SELECT program_id FROM course_runs WHERE run_id = '{run_id}'")
    query(f"UPDATE programs SET open_join = true WHERE program_id = '{program_id}'")
    digest = lambda value: sha256(value.encode()).hexdigest()
    clients = {"plain": "lqc_" + token_urlsafe(24)[:32].ljust(32, "x"), "chatgpt": "lqc_" + token_urlsafe(24)[:32].ljust(32, "y")}
    query(f"""INSERT INTO mcp_clients (client_id, client_name, redirect_uris) VALUES
                ('{clients["plain"]}', 'review host', ARRAY['https://host.example.invalid/cb']),
                ('{clients["chatgpt"]}', 'review chatgpt shape', ARRAY['https://chatgpt.com/connector_platform_oauth_redirect'])""")
    accounts = []

    def connect(scope="quest:read", client="plain"):
        account = query("INSERT INTO accounts DEFAULT VALUES RETURNING account_id")
        accounts.append(account)
        token = "lqa_" + token_urlsafe(32)
        query(f"""WITH g AS (INSERT INTO mcp_grants (account_id, client_id, resource, scope) VALUES ('{account}', '{clients[client]}', '{origin}/mcp', '{scope}')
                    RETURNING grant_id)
                  INSERT INTO mcp_tokens SELECT '\\x{digest(token)}', grant_id, 'access', clock_timestamp() + interval '1 hour' FROM g""")
        return account, token

    def rpc(token, method, params=None, headers=None, body=None):
        status, response_headers, text = request("POST", "/mcp", json.dumps(body or {"jsonrpc": "2.0", "id": 7, "method": method, "params": params or {}}),
                                                 Authorization="Bearer " + token, **{**RPC, **(headers or {})})
        return status, {name.lower(): value for name, value in response_headers.items()}, json.loads(text) if text else {}

    def tool(token, name, **arguments):
        status, _, body = rpc(token, "tools/call", {"name": name, "arguments": arguments})
        assert status == 200 and "result" in body, (name, status, body)
        return shown(body["result"])

    def participant_events():
        return int(query(f"SELECT count(*) FROM mcp_tool_events WHERE client_id = '{clients['plain']}' AND account_id IS NULL AND grant_id IS NULL"))

    try:
        account, token = connect()
        # Output schemas: every participant tool has one, and every answer the check reads below met it (the SDK checks).
        listed = rpc(token, "tools/list")[2]["result"]["tools"]
        assert all(each["outputSchema"]["type"] == "object" and each["_meta"]["securitySchemes"][0]["type"] == "oauth2" for each in listed), listed
        assert tool(token, "get_current_quest_brief")["structuredContent"]["status"] == "no_active_quest"

        # A refusal is recorded by tool and code with the client, without the account; a success is not.
        before = participant_events()
        tool(token, "find_courses")
        assert participant_events() == before
        unknown = tool(token, "get_course", courseId="00000000-0000-4000-8000-000000000000")
        assert unknown["structuredContent"]["code"] == "UNKNOWN_COURSE" and participant_events() == before + 1
        assert query(f"SELECT tool || ':' || outcome || ':' || code FROM mcp_tool_events WHERE client_id = '{clients['plain']}' "
                     "ORDER BY created_at DESC LIMIT 1") == "get_course:refused:UNKNOWN_COURSE"
        # A tool that throws (here the web role loses a table) reaches the host as one line and TOOL_FAILED, not the database's message.
        query(f"REVOKE SELECT ON course_runs FROM {web_role}")
        try:
            broken = tool(token, "find_courses")
        finally:
            query(f"GRANT SELECT ON course_runs TO {web_role}")
        assert broken["isError"] is True and broken["structuredContent"] == {"code": "TOOL_FAILED", "url": origin + "/"}, broken
        assert "course_runs" not in json.dumps(broken) and "permission" not in json.dumps(broken)
        assert query(f"SELECT code FROM mcp_tool_events WHERE client_id = '{clients['plain']}' ORDER BY created_at DESC LIMIT 1") == "TOOL_FAILED"

        # ChatGPT gets the scope challenge in a tool result; another host gets 403 with WWW-Authenticate. Nothing is joined.
        _, chatgpt = connect(client="chatgpt")
        status, headers, body = rpc(chatgpt, "tools/call", {"name": "join_course", "arguments": {"courseId": run_id}})
        challenge = body["result"]["_meta"]["mcp/www_authenticate"]
        assert status == 200 and body["id"] == 7 and body["result"]["isError"] is True and len(challenge) == 1, body
        assert 'error="insufficient_scope"' in challenge[0] and 'scope="quest:read quest:join"' in challenge[0] and "error_description=" in challenge[0]
        assert origin + '/.well-known/oauth-protected-resource/mcp"' in challenge[0]
        assert rpc(token, "tools/call", {"name": "join_course", "arguments": {"courseId": run_id}})[0] == 403
        assert query(f"SELECT count(*) FROM program_participations WHERE account_id IN ({', '.join(repr(each) for each in accounts)})".replace('"', "'")) == "0"

        # check_plan's handle: join_course takes it only from the account it was made for, unaltered, unexpired and unchanged.
        joiner, join_token = connect("quest:read quest:join")
        _, other_token = connect("quest:read quest:join")
        plan = tool(join_token, "check_plan", courseId=run_id, maxMinutes=600)["structuredContent"]
        assert plan["plan"].startswith("p1." + run_id + ".600.") and plan["planExpiresAt"], plan
        foreign = tool(other_token, "join_course", courseId=run_id, plan=plan["plan"])
        assert foreign["structuredContent"]["code"] == "PLAN_INVALID", foreign
        parts = plan["plan"].split(".")
        altered = ".".join([*parts[:2], "1440", *parts[3:]])
        assert tool(join_token, "join_course", courseId=run_id, plan=altered)["structuredContent"]["code"] == "PLAN_INVALID"
        ends = int(time.time()) - 1
        key = hmac.new(offer_key.encode(), b"mcp-plan-handle", sha256).digest()
        signed = base64.urlsafe_b64encode(hmac.new(key, f"plan:1:{joiner}:{run_id}:600:{parts[4]}:{ends}".encode(), sha256).digest()).decode().rstrip("=")
        expired = ".".join(["p1", run_id, "600", str(ends), parts[4], signed])
        assert tool(join_token, "join_course", courseId=run_id, plan=expired)["structuredContent"]["code"] == "PLAN_EXPIRED"
        definition = query(f"SELECT definition_id FROM course_slots WHERE run_id = '{run_id}' ORDER BY definition_id LIMIT 1")
        query(f"UPDATE quest_definitions SET duration_seconds = duration_seconds + 600 WHERE definition_id = '{definition}'")
        try:
            changed = tool(join_token, "join_course", courseId=run_id, plan=plan["plan"])
        finally:
            query(f"UPDATE quest_definitions SET duration_seconds = duration_seconds - 600 WHERE definition_id = '{definition}'")
        assert changed["structuredContent"]["code"] == "PLAN_CHANGED" and changed["structuredContent"]["plan"]["courseId"] == run_id, changed
        assert query(f"SELECT count(*) FROM program_participations WHERE account_id = '{joiner}'") == "0"
        joined = tool(join_token, "join_course", courseId=run_id, plan=plan["plan"])["structuredContent"]
        assert joined["planChecked"] is True and joined["already"] is False, joined

        # MCP 2026-07-28: no initialize, the version in the header and in _meta, the method in Mcp-Method. This server speaks 2025-11-25
        # and earlier, so it answers 400 with an error a dual-era host does not count as a modern one (-32020..-32022) and falls back.
        meta = {"io.modelcontextprotocol/protocolVersion": MODERN, "io.modelcontextprotocol/clientCapabilities": {},
                "io.modelcontextprotocol/clientInfo": {"name": "review host", "version": "1"}}
        for method in ("tools/list", "server/discover"):
            status, _, body = rpc(token, method, headers={"MCP-Protocol-Version": MODERN, "Mcp-Method": method},
                                  body={"jsonrpc": "2.0", "id": 9, "method": method, "params": {"_meta": meta}})
            assert status == 400 and body["error"]["code"] not in (-32020, -32021, -32022) and "2025-11-25" in body["error"]["message"], (method, body)
        # Falling back: initialize names the version the server speaks, and later requests carry it in the header.
        for asked, answered in ((MODERN, "2025-11-25"), ("2025-11-25", "2025-11-25"), ("2025-06-18", "2025-06-18"), ("2025-03-26", "2025-03-26")):
            status, _, body = rpc(token, "initialize", {"protocolVersion": asked, "capabilities": {}, "clientInfo": {"name": "review host", "version": "1"}})
            assert status == 200 and body["result"]["protocolVersion"] == answered, (asked, body)
            status, _, body = rpc(token, "tools/list", headers={"MCP-Protocol-Version": answered})
            assert status == 200 and len(body["result"]["tools"]) == len(listed), (answered, status)
    finally:
        listed_accounts = ", ".join(f"'{each}'" for each in accounts) or "NULL"
        query(f"""DELETE FROM ai_tool_calls WHERE client_id IN ('{clients["plain"]}', '{clients["chatgpt"]}'); DELETE FROM mcp_tool_events WHERE client_id IN ('{clients["plain"]}', '{clients["chatgpt"]}');
                  DELETE FROM mcp_tokens WHERE grant_id IN (SELECT grant_id FROM mcp_grants WHERE account_id IN ({listed_accounts}));
                  DELETE FROM mcp_grants WHERE account_id IN ({listed_accounts});
                  DELETE FROM mcp_clients WHERE client_id IN ('{clients["plain"]}', '{clients["chatgpt"]}');
                  DELETE FROM program_participations WHERE account_id IN ({listed_accounts});
                  UPDATE programs SET open_join = false WHERE program_id = '{program_id}'""")
    print("MCP 검토 남은 항목: 도구마다 출력 스키마, 거절은 도구·코드만 기록(계정 없음), 던진 오류는 한 줄과 TOOL_FAILED로 바꿔 DB 문구를 숨김, "
          "ChatGPT 클라이언트는 도구 결과의 mcp/www_authenticate(insufficient_scope와 필요한 범위), check_plan의 plan은 다른 계정·바꾼 값·끝난 것·"
          "바뀐 코스를 거절하고 그대로일 때만 참가, 2026-07-28 형식 요청은 400(-32000)으로 내려가게 하고 initialize는 2025-11-25·06-18·03-26으로 답하는 것을 확인했습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
