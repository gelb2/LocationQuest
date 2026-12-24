"""The participant AI's course tools on the disposable app: finding and reading courses with the course card's numbers, the server's
time check, joining with quest:join only, and what a read-only token, an unknown ID or an unjoined course cannot get.
정본: [권한과 도구](../USER-LLM-CANON.md#권한과-도구)"""
from hashlib import sha256
from mcp_refusal import shown
import json
from secrets import token_urlsafe

RPC = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream"}


def check_mcp_courses(request, query, origin, run_id):
    program_id = query(f"SELECT program_id FROM course_runs WHERE run_id = '{run_id}'")
    # A fresh account with two connections of the same host: reading, and reading with joining. The fixture course becomes open.
    query(f"UPDATE programs SET open_join = true WHERE program_id = '{program_id}'")
    account = query("INSERT INTO accounts DEFAULT VALUES RETURNING account_id")
    client = "lqc_" + token_urlsafe(24)[:32].ljust(32, "x")
    query(f"INSERT INTO mcp_clients (client_id, client_name, redirect_uris) VALUES ('{client}', 'course tools host', ARRAY['http://127.0.0.1:1/cb'])")
    tokens = {}
    for scope in ("quest:read", "quest:read quest:join"):
        token = "lqa_" + token_urlsafe(32)
        query(f"""WITH g AS (INSERT INTO mcp_grants (account_id, client_id, resource, scope) VALUES ('{account}', '{client}', '{origin}/mcp', '{scope}')
                    RETURNING grant_id)
                  INSERT INTO mcp_tokens SELECT '\\x{sha256(token.encode()).hexdigest()}', grant_id, 'access', clock_timestamp() + interval '1 hour' FROM g""")
        tokens[scope] = token
    read, join = tokens["quest:read"], tokens["quest:read quest:join"]

    def rpc(token, method, params=None):
        status, headers, body = request("POST", "/mcp", json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params or {}}),
                                        Authorization="Bearer " + token, **RPC)
        return status, {name.lower(): value for name, value in headers.items()}, json.loads(body)

    def tool(token, name, **arguments):
        status, _, body = rpc(token, "tools/call", {"name": name, "arguments": arguments})
        assert status == 200 and "result" in body, (name, status, body)
        assert "structuredContent" in shown(body["result"]), (name, body["result"])
        return body["result"]

    try:
        places = int(query(f"SELECT count(*) FROM course_slots WHERE run_id = '{run_id}'"))
        limits = query(f"""SELECT sum(ceil(duration_seconds / 60.0))::integer FROM course_slots JOIN quest_definitions USING (definition_id)
                           WHERE run_id = '{run_id}'""")
        names = query(f"""SELECT string_agg(place.name, '|') FROM course_slots slot JOIN quest_definitions USING (definition_id)
                          JOIN place_versions place USING (place_version_id) WHERE slot.run_id = '{run_id}'""").split("|")
        issues = query("SELECT count(*) FROM quest_issues")

        # Found and read by ID with the card's numbers and the game's address; no place name before joining.
        found = tool(read, "find_courses")["structuredContent"]["courses"]
        course = next(item for item in found if item["id"] == run_id)
        assert course["places"] == places and course["joined"] is False and course["address"] == origin + "/runs/" + run_id, course
        assert "found" not in course and "next" not in course
        read_back = tool(read, "get_course", courseId=run_id)
        assert {key: read_back["structuredContent"][key] for key in course} == course and "next" not in read_back["structuredContent"]
        assert not [name for name in names if name in json.dumps(found) + json.dumps(read_back)], names
        # Filters the server applies: a course without a walked length has no minutes, so a time budget leaves it out.
        assert run_id not in [item["id"] for item in tool(read, "find_courses", maxMinutes=600)["structuredContent"]["courses"]]
        unknown = tool(read, "get_course", courseId="00000000-0000-4000-8000-000000000000")
        assert unknown["isError"] is True and unknown["structuredContent"]["code"] == "UNKNOWN_COURSE"
        assert rpc(read, "tools/call", {"name": "get_course", "arguments": {"courseId": "경안천 한 바퀴"}})[2]["result"]["isError"] is True

        # The server's time: this course has no walked length, so the sum of its missions' limits counts.
        short = tool(read, "check_plan", courseId=run_id, maxMinutes=1)["structuredContent"]
        assert short["fits"] is False and short["reasons"] == ["OVER_TIME"] and short["expectedMinutes"] == int(limits), short
        assert short["basis"] == "limits_left" and short["left"] == places
        assert tool(read, "check_plan", courseId=run_id, maxMinutes=1440)["structuredContent"]["fits"] is True

        # Joining needs quest:join: a read-only token gets 403 with the scope to ask for, and nothing is written.
        status, headers, _ = rpc(read, "tools/call", {"name": "join_course", "arguments": {"courseId": run_id}})
        assert status == 403 and 'error="insufficient_scope"' in headers["www-authenticate"], headers
        assert 'scope="quest:read quest:join"' in headers["www-authenticate"]
        assert query(f"SELECT count(*) FROM program_participations WHERE account_id = '{account}'") == "0"
        first = tool(join, "join_course", courseId=run_id)["structuredContent"]
        again = tool(join, "join_course", courseId=run_id)["structuredContent"]
        page = origin + "/runs/" + run_id
        assert first == {"courseId": run_id, "joined": True, "already": False, "planChecked": False, "address": page, "url": page, "nextUrl": page}, first
        assert again == {**first, "already": True}
        assert query(f"SELECT count(*) FROM program_participations WHERE account_id = '{account}'") == "1"
        assert query("SELECT count(*) FROM quest_issues") == issues  # joining issues no mission

        # Joined: progress and the mission the course screen would offer now, read without writing.
        joined = tool(read, "get_course", courseId=run_id)["structuredContent"]
        assert joined["joined"] is True and joined["found"] == 0 and joined["left"] == places, joined
        assert joined["next"]["open"] is False and joined["next"]["place"] in names and joined["next"]["limitMinutes"] > 0, joined
        assert query("SELECT count(*) FROM quest_issues") == issues
        # A token of another resource or scope is refused before any tool runs.
        query(f"UPDATE mcp_grants SET scope = 'cms:draft' WHERE account_id = '{account}' AND scope = 'quest:read'")
        assert rpc(read, "tools/list")[0] == 401  # a scope this resource never grants: invalid_token
    finally:
        query(f"""DELETE FROM ai_tool_calls WHERE client_id = '{client}'; DELETE FROM mcp_tool_events WHERE client_id = '{client}';
                  DELETE FROM mcp_tokens WHERE grant_id IN (SELECT grant_id FROM mcp_grants WHERE account_id = '{account}');
                  DELETE FROM mcp_grants WHERE account_id = '{account}'; DELETE FROM mcp_clients WHERE client_id = '{client}';
                  DELETE FROM program_participations WHERE account_id = '{account}'; DELETE FROM accounts WHERE account_id = '{account}';
                  UPDATE programs SET open_join = false WHERE program_id = '{program_id}'""")
    print("참가자 AI 코스 도구: 코스 찾기·읽기가 코스 카드와 같은 값과 게임 주소를 주고 참가 전에는 장소 이름을 주지 않으며, 없는 ID는 UNKNOWN_COURSE, "
          "시간 계산은 미션 제한 시간 합으로 넘침을 알리고, 읽기 토큰의 참가는 403 insufficient_scope(필요한 범위 포함), 참가 토큰은 한 번만 참가하고 미션을 발급하지 않으며, "
          "참가 뒤 지금 받을 미션의 장소를 쓰기 없이 읽는 것을 확인했습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
