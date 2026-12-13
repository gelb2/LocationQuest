"""Seoul through the participant AI tools, as the service runs now: no course of its own, personal courses only (PAUSE-TODO-PLAN H).
The places-only files of every zone (db/places/seoul) register without a course and again without change, each place once across
zones; find_places gives each zone and its places with Seoul map links; in each zone a personal course of three of its places is
made, and in the first zone it is joined, its mission accepted without location and read back in the brief. Gwangju's areas and
places answer as before.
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
FOLDER = ROOT / "db/places/seoul"
REGIONS = ROOT / "game-map/geodata/cities/seoul/regions.json"


def seoul_zones_have_places(folder=FOLDER, regions=REGIONS):
    """Every Seoul region of the map has its places file, with places in it, named by the region (2026-12-13 audit G03: the map had
    samseong and the places folder had no samseong.json, and no check saw it). A file without a region is a zone the map is still
    building (scripts/build-seoul-places.py) and is allowed. Returns the zones and their place counts in the map's order."""
    zones = [region["id"] for region in json.loads(Path(regions).read_text())]
    files = {path.stem: json.loads(path.read_text()) for path in sorted(Path(folder).glob("*.json"))}
    missing = [zone for zone in zones if zone not in files]
    assert not missing, f"지도 구역에 장소 파일이 없습니다: {', '.join(missing)} (scripts/build-seoul-places.py로 만든다)"
    for name, area in files.items():
        assert area["areaCode"] == name and area["places"], (name, area.get("areaCode"), len(area.get("places", [])))
    return [(zone, len(files[zone]["places"])) for zone in zones]


def metres(a, b):
    return math.hypot((a["latitude"] - b["latitude"]) * 111_000, (a["longitude"] - b["longitude"]) * 111_320 * math.cos(math.radians(a["latitude"])))


def check_seoul_places(request, query, origin, guarded_node, owner_env, actor):
    seoul_zones_have_places()
    areas = [json.loads(path.read_text()) for path in sorted(FOLDER.glob("*.json"))]
    assert all(area["course"] is None and area["program"] is None for area in areas)
    records = [(place["source"]["provider"], place["record"]) for area in areas for place in area["places"]]
    assert len(records) == len(set(records)), "a place is in two zones"

    def connect():
        """A fresh account and token: personal courses are three a day for one account."""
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
        return tool

    tool = connect()
    gwangju = tool("find_places", city="gwangju")
    runs, courses = query("SELECT count(*) FROM course_runs"), query("SELECT count(*) FROM programs")

    def register(who):
        result = subprocess.run([*guarded_node, "scripts/register-area-course.mjs", str(FOLDER), who, "--publish"], cwd=ROOT, env=owner_env,
                                text=True, capture_output=True, timeout=180)
        assert result.returncode == 0, result.stderr
        # "auto" names the operator account it found itself, an ID and nothing else.
        assert who != "auto" or len(result.stderr.split("운영 계정 ")[1].split()[0]) == 36, result.stderr
        return {line["name"]: line for line in map(json.loads, result.stdout.splitlines())}

    # Registering needs place_admin and quest_publisher; checks before this one take roles off the fixture account and put them back.
    lent = query(f"""INSERT INTO account_roles SELECT '{actor}', role FROM unnest(ARRAY['place_admin', 'quest_publisher']) role
                     ON CONFLICT DO NOTHING RETURNING role""").split()
    try:
        first, again = register(actor), register("auto")
    finally:
        if lent:
            query(f"DELETE FROM account_roles WHERE account_id = '{actor}' AND role = ANY(ARRAY{lent}::text[])")
    for area in areas:
        code, count = area["areaCode"], len(area["places"])
        assert first[code]["places"]["created"] == count and first[code]["outcome"] == "places only", first[code]
        assert again[code]["places"]["kept"] == count, ("registering again changes nothing", again[code])
    # Places only: no program and no course came with them.
    assert query("SELECT count(*) FROM course_runs") == runs and query("SELECT count(*) FROM programs") == courses

    # Every zone, its places with Seoul map links; Gwangju's answer is the same as before.
    assert tool("find_places", city="gwangju") == gwangju
    seoul = {item["areaCode"]: item["places"] for item in tool("find_places", city="seoul")["areas"]}
    assert seoul == {area["areaCode"]: len(area["places"]) for area in areas}, seoul
    made = {}
    for area in areas:
        tool = connect()
        listed = [place for kind in ("공원", None) for place in tool("find_places", areaCode=area["areaCode"], **({"kind": kind} if kind else {}))["places"]
                  if place["kind"] != "버스정류장"]
        assert listed and all("/game-map/index.html?city=seoul&view=3d&spot=" in place["mapUrl"] for place in listed), area["areaCode"]
        # Three of the zone's places, each next one 250 m to 1.5 km on, so the walk is within what a personal course takes.
        chosen = None
        for start in listed:
            path = [start]
            while len(path) < 3:
                ahead = [place for place in listed if place not in path and 250 <= metres(path[-1], place) <= 1500]
                if not ahead:
                    break
                path.append(min(ahead, key=lambda place: metres(path[-1], place)))
            if len(path) == 3:
                chosen = path
                break
        assert chosen, ("no three places of the zone within a walk", area["areaCode"])
        course = tool("create_personal_course", stops=[{"placeId": place["id"]} for place in chosen])
        assert course.get("outcome") == "created", (area["areaCode"], course)
        made[area["areaCode"]] = (tool, course, chosen)

    # In the first zone the course is joined, its first mission accepted by the app and read back in the brief.
    tool, course, chosen = made[areas[0]["areaCode"]]
    assert tool("join_course", courseId=course["runId"])["joined"] is True
    accepted = tool("accept_mission", courseId=course["runId"])
    assert accepted["outcome"] == "accepted" and accepted["withoutLocation"] is True and accepted["place"] in [place["name"] for place in chosen], accepted
    brief = tool("get_current_quest_brief")
    assert brief["status"] == "active_quest" and brief["place"] == accepted["place"] and brief["url"].endswith("/quests/" + accepted["issueId"]), brief
    print(f"서울 장소: {len(areas)}개 구역 {len(records)}곳을 코스 없이 한 번씩 등록(다시 등록해도 그대로), AI 도구가 구역마다 장소와 서울 지도 링크를 주고 "
          f"구역마다 장소 3곳으로 개인 코스를 만들었으며, 첫 구역 코스는 참가·위치 없이 미션 수락·진행 중 미션 읽기까지 했습니다. 광주 답은 그대로였습니다.")


def check_seoul_zone_files():
    """The region-to-file check, on this tree and on a copy without one region's file."""
    import shutil
    import tempfile
    zones = seoul_zones_have_places()
    with tempfile.TemporaryDirectory() as folder:
        for path in FOLDER.glob("*.json"):
            shutil.copy(path, folder)
        Path(folder, zones[-1][0] + ".json").unlink()
        try:
            seoul_zones_have_places(folder)
        except AssertionError as error:
            assert zones[-1][0] in str(error), error
        else:
            raise AssertionError("a region without its places file passed")
    print(f"서울 구역과 장소 파일: 지도 구역 {len(zones)}개 모두 장소 파일이 있습니다("
          + ", ".join(f"{zone} {count}" for zone, count in zones) + f", 합 {sum(count for _, count in zones)}곳). 파일 하나를 뺀 사본은 그 구역 이름으로 실패했습니다.")


if __name__ == "__main__":
    check_seoul_zone_files()
