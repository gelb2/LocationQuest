"""The participant AI's tools with places in two cities: without `city` they answer as before Seoul, `city` keeps one city, a Seoul
place's map opens Seoul's map, and a personal course does not join the two cities. The Seoul places are archived again at the end.
정본: [도시별 지도 자료](../INFRASTRUCTURE-MIGRATION-CANON.md#도시별-지도-자료)"""
from hashlib import sha256
from mcp_refusal import shown
import json
from secrets import token_urlsafe

RPC = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream"}
# Around N서울타워: two in their own area, two in Gwangju's area to test the course rule.
SEOUL = [("남산 시험 팔각정", "seoul-test", 37.5513, 126.9880), ("남산 시험 봉수대", "seoul-test", 37.5510, 126.9886),
         ("남산 시험 전망대", "gyeongan", 37.5508, 126.9891), ("남산 시험 계단", "gyeongan", 37.5505, 126.9878)]


def check_mcp_cities(request, query, origin):
    account = query("INSERT INTO accounts DEFAULT VALUES RETURNING account_id")
    client = "lqc_" + token_urlsafe(24)[:32].ljust(32, "x")
    query(f"INSERT INTO mcp_clients (client_id, client_name, redirect_uris) VALUES ('{client}', 'city tools host', ARRAY['http://127.0.0.1:1/cb'])")
    token = "lqa_" + token_urlsafe(32)
    query(f"""WITH g AS (INSERT INTO mcp_grants (account_id, client_id, resource, scope)
                VALUES ('{account}', '{client}', '{origin}/mcp', 'quest:read course:personal') RETURNING grant_id)
              INSERT INTO mcp_tokens SELECT '\\x{sha256(token.encode()).hexdigest()}', grant_id, 'access', clock_timestamp() + interval '1 hour' FROM g""")

    def tool(name, **arguments):
        status, _, body = request("POST", "/mcp", json.dumps({"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": name, "arguments": arguments}}),
                                  Authorization="Bearer " + token, **RPC)
        assert status == 200, (name, status, body)
        return shown(json.loads(body)["result"])["structuredContent"]

    before = tool("find_places")
    assert tool("find_places", city="gwangju") == before and tool("find_places", city="seoul")["areas"] == []
    ids = []
    for name, area, latitude, longitude in SEOUL:
        ids.append(query(f"""WITH p AS (INSERT INTO places DEFAULT VALUES RETURNING place_id),
            v AS (INSERT INTO place_versions (place_id, version_no, name, kind, area_code, address, published_at)
                  SELECT place_id, 1, '{name}', '공원', '{area}', '서울특별시 중구', clock_timestamp() FROM p RETURNING place_id, place_version_id),
            e AS (INSERT INTO place_entrances (place_id) SELECT place_id FROM p RETURNING place_id, entrance_id)
            INSERT INTO place_entrance_versions SELECT v.place_id, v.place_version_id, e.entrance_id, '입구', {latitude}, {longitude}, clock_timestamp()
            FROM v JOIN e USING (place_id) RETURNING place_id"""))
    query("UPDATE places SET status = 'active', current_public_version_id = version.place_version_id FROM place_versions version "
          f"WHERE version.place_id = places.place_id AND places.place_id IN ({', '.join(repr(id) for id in ids)})")
    try:
        areas = tool("find_places")["areas"]
        assert "seoul-test" in [area["areaCode"] for area in areas]
        assert [area["areaCode"] for area in tool("find_places", city="seoul")["areas"]] == ["seoul-test"]
        assert "seoul-test" not in [area["areaCode"] for area in tool("find_places", city="gwangju")["areas"]]
        seoul = tool("find_places", areaCode="seoul-test")["places"]
        assert len(seoul) == 2 and all("/game-map/index.html?city=seoul&view=3d&spot=" in place["mapUrl"] for place in seoul), seoul
        mixed = tool("find_places", areaCode="gyeongan", city="seoul")["places"]
        assert sorted(place["name"] for place in mixed) == ["남산 시험 계단", "남산 시험 전망대"], mixed
        gwangju = tool("find_places", areaCode="gyeongan", city="gwangju")["places"]
        assert gwangju and all("city=" not in place["mapUrl"] for place in gwangju)
        assert tool("find_courses", city="seoul")["courses"] == []
        # Two Seoul places and a Gwangju one of the same area: refused for the cities, nothing written.
        runs = query("SELECT count(*) FROM course_runs")
        refused = tool("create_personal_course", stops=[{"placeId": ids[2]}, {"placeId": ids[3]}, {"placeId": gwangju[0]["id"]}])
        codes = [blocker["code"] for blocker in refused["blockers"]]
        assert refused["code"] == "RULE_FAILED" and "CITIES_DIFFER" in codes and "AREAS_DIFFER" not in codes, refused
        assert query("SELECT count(*) FROM course_runs") == runs
    finally:
        query(f"UPDATE places SET status = 'archived' WHERE place_id IN ({', '.join(repr(id) for id in ids)})")
    assert tool("find_places") == before
    print("AI 도구의 도시 구분: 도시 없이 부르면 그대로, 서울 장소는 서울 지도로, 두 도시를 잇는 개인 코스는 거절했습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
