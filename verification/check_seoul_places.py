"""Seoul (Namsan zone) through the participant AI tools, as the service runs now: no course of its own, personal courses only
(PAUSE-TODO-PLAN H). The places-only file registers without a course and again without change; find_places gives the Seoul area and
places with Seoul map links; a personal course of Seoul places is made, joined, its mission accepted without location, and the brief
reads it. Gwangju's areas and places answer as before.
정본: [도시별 지도 자료](../INFRASTRUCTURE-MIGRATION-CANON.md#도시별-지도-자료) · [개인 코스](../USER-LLM-CANON.md#개인-코스)"""
from hashlib import sha256
import json
import math
from pathlib import Path
from secrets import token_urlsafe
import subprocess

from mcp_refusal import shown

ROOT = Path(__file__).resolve().parent.parent
RPC = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream"}
FILE = ROOT / "db/places/seoul/namsan.json"


def check_seoul_places(request, query, origin, guarded_node, owner_env, actor):
    area = json.loads(FILE.read_text())
    assert area["course"] is None and area["program"] is None and area["areaCode"] == "namsan"
    account = query("INSERT INTO accounts DEFAULT VALUES RETURNING account_id")
    client = "lqc_" + token_urlsafe(24)[:32].ljust(32, "x")
    query(f"INSERT INTO mcp_clients (client_id, client_name, redirect_uris) VALUES ('{client}', 'seoul places host', ARRAY['http://127.0.0.1:1/cb'])")
    token = "lqa_" + token_urlsafe(32)
    query(f"""WITH g AS (INSERT INTO mcp_grants (account_id, client_id, resource, scope)
                VALUES ('{account}', '{client}', '{origin}/mcp', 'quest:read quest:join course:personal quest:play') RETURNING grant_id)
              INSERT INTO mcp_tokens SELECT '\\x{sha256(token.encode()).hexdigest()}', grant_id, 'access', clock_timestamp() + interval '1 hour' FROM g""")

    def tool(name, **arguments):
        query("DELETE FROM request_counts")
        status, _, body = request("POST", "/mcp", json.dumps({"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": name, "arguments": arguments}}),
                                  Authorization="Bearer " + token, **RPC)
        assert status == 200, (name, status, body)
        result = shown(json.loads(body)["result"])
        return result.get("structuredContent", result)

    gwangju = tool("find_places", city="gwangju")
    runs, courses = query("SELECT count(*) FROM course_runs"), query("SELECT count(*) FROM programs")

    def register():
        result = subprocess.run([*guarded_node, "scripts/register-area-course.mjs", str(FILE.parent), actor, "--publish"], cwd=ROOT, env=owner_env,
                                text=True, capture_output=True, timeout=120)
        assert result.returncode == 0, result.stderr
        return [json.loads(line) for line in result.stdout.splitlines()]

    # Registering needs place_admin and quest_publisher; checks before this one take roles off the fixture account and put them back.
    lent = query(f"""INSERT INTO account_roles SELECT '{actor}', role FROM unnest(ARRAY['place_admin', 'quest_publisher']) role
                     ON CONFLICT DO NOTHING RETURNING role""").split()
    try:
        first = register()
        again = register()
    finally:
        if lent:
            query(f"DELETE FROM account_roles WHERE account_id = '{actor}' AND role = ANY(ARRAY{lent}::text[])")
    assert first[0]["places"]["created"] == len(area["places"]) and first[0]["outcome"] == "places only", first
    assert again[0]["places"]["kept"] == len(area["places"]), "registering again changes nothing"
    # Places only: no program and no course came with them.
    assert query("SELECT count(*) FROM course_runs") == runs and query("SELECT count(*) FROM programs") == courses

    # The Seoul area, its places with Seoul map links; Gwangju's answer is the same as before.
    assert tool("find_places", city="gwangju") == gwangju
    seoul = tool("find_places", city="seoul")["areas"]
    assert [item["areaCode"] for item in seoul] == ["namsan"] and seoul[0]["places"] == len(area["places"]), seoul
    parks = tool("find_places", areaCode="namsan", kind="공원")["places"]
    assert parks and all("/game-map/index.html?city=seoul&view=3d&spot=" in place["mapUrl"] for place in parks), parks[:2]

    # A personal course of three parks close together, joined; its first mission accepted by the app and read back in the brief.
    def metres(a, b):
        return math.hypot((a["latitude"] - b["latitude"]) * 111_000, (a["longitude"] - b["longitude"]) * 111_320 * math.cos(math.radians(a["latitude"])))
    # Each next park 250 m to 1.5 km on from the last, so the walk is within the 300 m to 6 km a personal course takes.
    chosen = [parks[0]]
    while len(chosen) < 3:
        chosen.append(min((place for place in parks if place not in chosen and 250 <= metres(chosen[-1], place) <= 1500),
                          key=lambda place: metres(chosen[-1], place)))
    made = tool("create_personal_course", stops=[{"placeId": place["id"]} for place in chosen])
    assert made.get("outcome") == "created", made
    joined = tool("join_course", courseId=made["runId"])
    assert joined["joined"] is True, joined
    accepted = tool("accept_mission", courseId=made["runId"])
    assert accepted["outcome"] == "accepted" and accepted["withoutLocation"] is True and accepted["place"] in [place["name"] for place in chosen], accepted
    brief = tool("get_current_quest_brief")
    assert brief["status"] == "active_quest" and brief["place"] == accepted["place"] and brief["url"].endswith("/quests/" + accepted["issueId"]), brief
    print(f"서울 장소: 남산 구역 {len(area['places'])}곳을 코스 없이 등록(다시 등록해도 그대로), AI 도구가 서울 지역·장소와 서울 지도 링크를 주고, "
          f"서울 공원 3곳으로 개인 코스를 만들어 참가·위치 없이 미션 수락·진행 중 미션 읽기까지 했습니다. 광주 답은 그대로였습니다.")
