"""Personal courses through the participant MCP on the disposable app, after the 17 courses are registered: 100 synthetic plans
(valid ones, invented IDs, too few or too many places, the same place twice, two areas, too many bus stops, over the time budget,
an unconfirmed feature) and only the plans within the rules make a course. Repeats, the daily limit, the scope and closing the
account as well. 정본: [개인 코스](../USER-LLM-CANON.md#개인-코스)"""
from hashlib import sha256
from mcp_refusal import shown
import json
import math
import random
from secrets import token_urlsafe
import uuid

RPC = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream"}
STOP = "버스정류장"


def straight(a, b):
    return math.hypot((a["lat"] - b["lat"]) * 111_000, (a["lon"] - b["lon"]) * 111_320 * math.cos(math.radians(a["lat"])))


def check_mcp_personal(request, query, origin):
    rows = json.loads(query("""SELECT json_agg(row_to_json(p)) FROM (
      SELECT DISTINCT place.place_id::text AS id, version.area_code AS area, version.kind, entrance.latitude AS lat, entrance.longitude AS lon,
        EXISTS (SELECT 1 FROM course_slots slot JOIN quest_definitions definition USING (definition_id) WHERE definition.place_id = place.place_id) AS used
      FROM places place JOIN place_versions version ON version.place_version_id = place.current_public_version_id
      JOIN LATERAL (SELECT latitude, longitude FROM place_entrance_versions WHERE place_version_id = version.place_version_id
        ORDER BY verified_at, entrance_id LIMIT 1) entrance ON true WHERE place.status = 'active') p"""))
    areas = {}
    for row in rows:
        areas.setdefault(row["area"], []).append(row)
    # The area with most places from registered courses (their entrance missions pass the validator) and one with bus stops.
    home = max(areas, key=lambda area: sum(1 for row in areas[area] if row["used"] and row["kind"] != STOP))
    usable = [row for row in areas[home] if row["used"] and row["kind"] != STOP]
    stops_area = max(areas, key=lambda area: sum(1 for row in areas[area] if row["used"] and row["kind"] == STOP))
    bus = [row for row in areas[stops_area] if row["used"] and row["kind"] == STOP]
    others = [row for row in areas[stops_area] if row["used"] and row["kind"] != STOP]
    away = next(row for area in areas if area != home for row in areas[area])
    assert len(usable) >= 6 and len(bus) >= 2 and others, (home, len(usable), stops_area, len(bus))
    rng = random.Random(20261206)

    def chain(count, budget):
        """Nearest-neighbour chain of places from the home area whose straight walk stays within the budget, at least 300 m."""
        for _ in range(200):
            path = [rng.choice(usable)]
            while len(path) < count:
                path.append(min((row for row in usable if row not in path), key=lambda row: straight(path[-1], row)))
            total = sum(straight(a, b) for a, b in zip(path, path[1:]))
            if 300 <= total <= budget:
                return path, total
        raise AssertionError("no chain")

    plans = []  # (expected outcome, expected blocker code or None, arguments)
    for index in range(100):
        kind = index % 10
        if kind in (0, 1, 2):
            path, _ = chain(rng.randint(3, 5), 3000)
            plans.append(("created", None, {"stops": [{"placeId": row["id"]} for row in path]}))
        elif kind == 3:
            path, _ = chain(3, 3000)
            plans.append(("UNKNOWN_PLACE", None, {"stops": [{"placeId": row["id"]} for row in path[:2]] + [{"placeId": str(uuid.UUID(int=rng.getrandbits(128)))}]}))
        elif kind == 4:
            path, _ = chain(3, 3000)
            plans.append(("RULE_FAILED", "TOO_FEW_PLACES", {"stops": [{"placeId": row["id"]} for row in path[:2]]}))
        elif kind == 5:
            plans.append(("RULE_FAILED", "TOO_MANY_PLACES", {"stops": [{"placeId": row["id"]} for row in (usable * 3)[:13]]}))
        elif kind == 6:
            path, _ = chain(3, 3000)
            plans.append(("RULE_FAILED", "SAME_PLACE", {"stops": [{"placeId": row["id"]} for row in path + [path[0]]]}))
        elif kind == 7:
            path, _ = chain(3, 3000)
            plans.append(("RULE_FAILED", "AREAS_DIFFER", {"stops": [{"placeId": row["id"]} for row in path] + [{"placeId": away["id"]}]}))
        elif kind == 8:
            picked = bus[:2] + others[:1]
            plans.append(("RULE_FAILED", "TOO_MANY_STOPS", {"stops": [{"placeId": row["id"]} for row in picked]}))
        else:
            if index % 20 == 9:
                path, total = chain(4, 3000)
                if total >= 600:
                    plans.append(("RULE_FAILED", "OVER_TIME", {"stops": [{"placeId": row["id"]} for row in path], "maxMinutes": 15}))
                    continue
            path, _ = chain(3, 3000)
            plans.append(("UNVERIFIED_FEATURE", None, {"stops": [{"placeId": path[0]["id"], "featureId": str(uuid.UUID(int=rng.getrandbits(128)))}]
                                                       + [{"placeId": row["id"]} for row in path[1:]]}))

    client = "lqc_" + token_urlsafe(24)[:32]
    query(f"INSERT INTO mcp_clients (client_id, client_name, redirect_uris) VALUES ('{client}', 'personal course host', ARRAY['http://127.0.0.1:1/cb'])")
    accounts = []

    def connect(scope="quest:read course:personal"):
        account = query("INSERT INTO accounts DEFAULT VALUES RETURNING account_id")
        token = "lqa_" + token_urlsafe(32)
        query(f"""WITH g AS (INSERT INTO mcp_grants (account_id, client_id, resource, scope) VALUES ('{account}', '{client}', '{origin}/mcp', '{scope}')
                    RETURNING grant_id)
                  INSERT INTO mcp_tokens SELECT '\\x{sha256(token.encode()).hexdigest()}', grant_id, 'access', clock_timestamp() + interval '1 hour' FROM g""")
        accounts.append(account)
        return account, token

    def create(token, arguments):
        status, headers, body = request("POST", "/mcp", json.dumps({"jsonrpc": "2.0", "id": 1, "method": "tools/call",
                                                                     "params": {"name": "create_personal_course", "arguments": arguments}}),
                                        Authorization="Bearer " + token, **RPC)
        parsed = json.loads(body)
        shown(parsed.get("result"))
        return status, {name.lower(): value for name, value in headers.items()}, parsed

    programs_before = int(query("SELECT count(*) FROM programs"))
    # Three plans an account at most: the daily limit is three, and tool calls are 20 a minute for each account.
    connections = [connect() for _ in range(34)]
    created, outcomes = [], {}
    for index, (expected, code, arguments) in enumerate(plans):
        account, token = connections[index % len(connections)]
        status, _, body = create(token, arguments)
        assert status == 200 and "result" in body, (index, status, body)
        result = body["result"]
        if expected == "created":
            value = result["structuredContent"]
            assert not result.get("isError") and value["outcome"] == "created", (index, arguments, result)
            assert value["places"] == len(arguments["stops"]) and value["address"] == origin + "/runs/" + value["runId"]
            # Time limits are the registration's: the first place counts a 500 m walk, so 13 minutes; none under 10.
            assert value["limitsMinutes"][0] == 13 and min(value["limitsMinutes"]) >= 10, value
            created.append((account, value["runId"], len(arguments["stops"])))
        else:
            assert result.get("isError") is True and result["structuredContent"]["code"] == expected, (index, arguments, result)
            if code:
                assert code in [blocker["code"] for blocker in result["structuredContent"]["blockers"]], (index, code, result)
        outcomes[expected] = outcomes.get(expected, 0) + 1
    assert outcomes["created"] == 30 and sum(outcomes.values()) == 100, outcomes
    # Only the plans within the rules wrote anything: one private program, one participant and one run each.
    assert int(query("SELECT count(*) FROM programs")) - programs_before == len(created)
    for account, run, places in created:
        row = query(f"""SELECT program.open_join::text || ' ' || personal.origin || ' ' || personal.origin_client || ' ' ||
                          (SELECT count(*) FROM program_participations joined WHERE joined.program_id = program.program_id) || ' ' ||
                          (SELECT count(*) FROM course_slots slot WHERE slot.run_id = personal.run_id)
                        FROM personal_courses personal JOIN programs program USING (program_id) WHERE personal.run_id = '{run}'""")
        assert row == f"false assist-mcp personal course host 1 {places}", (run, row)

    # The same plan again gives the same course; a fourth new plan the same day is refused; a token without the scope gets 403.
    account, token = connections[0]
    first = next(arguments for index, (expected, _, arguments) in enumerate(plans) if expected == "created" and index % len(connections) == 0)
    again = create(token, first)[2]["result"]["structuredContent"]
    owned = [run for owner, run, _ in created if owner == account]
    assert again["outcome"] == "existing" and again["runId"] in owned, again
    fresh, _ = chain(3, 3000)
    for budget in (240, 238, 236):
        if len(owned) < 3:
            made = create(token, {"stops": [{"placeId": row["id"]} for row in chain(3, 3000)[0]], "maxMinutes": budget})[2]["result"]["structuredContent"]
            assert made["outcome"] == "created", made
            owned.append(made["runId"])
    limited = create(token, {"stops": [{"placeId": row["id"]} for row in fresh], "maxMinutes": 239})[2]["result"]
    assert limited["isError"] is True and limited["structuredContent"]["code"] == "DAILY_LIMIT", limited
    reader_account, reader = connect("quest:read")
    status, headers, _ = create(reader, first)
    assert status == 403 and 'error="insufficient_scope"' in headers["www-authenticate"] and "course:personal" in headers["www-authenticate"]
    assert query(f"SELECT count(*) FROM personal_courses WHERE account_id = '{reader_account}'") == "0"
    # Only its owner sees a personal course; joining it is not possible for anyone else.
    other_account, other = connect("quest:read quest:join")
    status, _, body = request("POST", "/mcp", json.dumps({"jsonrpc": "2.0", "id": 1, "method": "tools/call",
                                                          "params": {"name": "join_course", "arguments": {"courseId": owned[0]}}}),
                              Authorization="Bearer " + other, **RPC)
    assert shown(json.loads(body)["result"])["structuredContent"]["code"] == "UNKNOWN_COURSE"
    # Closing the account deletes its personal courses and stops their runs.
    query(f"UPDATE accounts SET closed_at = clock_timestamp() WHERE account_id = '{account}'")
    assert query(f"SELECT count(*) FROM personal_courses WHERE account_id = '{account}'") == "0"
    assert query(f"SELECT count(*) FROM course_runs WHERE run_id = ANY (ARRAY{owned}::uuid[]) AND paused_at IS NULL") == "0"
    query(f"""DELETE FROM ai_tool_calls WHERE client_id = '{client}'; DELETE FROM mcp_tool_events WHERE client_id = '{client}';
              DELETE FROM mcp_tokens WHERE grant_id IN (SELECT grant_id FROM mcp_grants WHERE client_id = '{client}');
              DELETE FROM mcp_grants WHERE client_id = '{client}'; DELETE FROM mcp_clients WHERE client_id = '{client}'""")
    print(f"개인 코스: 합성 계획 100개 가운데 규칙을 지킨 {outcomes['created']}개만 비공개 프로그램·참가자 1명·코스로 저장했고, 없는 장소 ID·현장 확인 안 한 특징·장소 수 부족과 초과·"
          "같은 장소·두 지역·버스 정류장 과다·시간 초과는 이유와 함께 거절하고 아무것도 쓰지 않았습니다. 제한 시간은 등록과 같은 식(첫 장소 13분)이었고, "
          "같은 계획은 같은 코스, 하루 네 번째는 거절, 권한 없는 토큰은 403, 다른 참가자는 참가할 수 없고, 계정을 닫으면 개인 코스가 지워졌습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
