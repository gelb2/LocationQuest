"""Send failures from many phones at once, then look at what the database kept and what the operator sees."""
from concurrent.futures import ThreadPoolExecutor
import json
import os


def check_failures(request, query, origin, operator_cookie, db_log):
    if os.environ.get("LOCATIONQUEST_TEST_BROWSER") == "1":
        seen = query("SELECT string_agg(concat_ws(' ', kind, screen, browser, times), ',' ORDER BY browser, kind) FROM screen_failures").split(",")
        assert [line for line in seen if "카카오톡" in line] == ["camera_denied check Android 카카오톡 1", "map_failed game-map Android 카카오톡 1"], seen
    query("DELETE FROM screen_failures")

    def send(failures, agent="Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) Version/19.1 Mobile/15E148 Safari/604.1", **headers):
        return request("POST", "/api/failures", body=json.dumps({"failures": failures}),
                       **{"Origin": origin, "User-Agent": agent, "X-Forwarded-For": "203.0.113.30", **headers})[0]

    # The map sends no build: it belongs to the one that serves it. That is how this check learns the build's name.
    assert send(["map_failed game-map"]) == 200
    build = query("SELECT version FROM screen_failures")
    query("DELETE FROM screen_failures")
    good = f"camera_denied quests {build}"
    for refused in (None, [], [good] * 21, ["toString quests 2026-12-05T05:08"], ["camera_denied runs?with=0123456789ab 2026-12-05T05:08"],
                    ["camera_denied quests 37.408807,127.261098"], [good, "camera_denied"]):
        assert send(refused) == 400, refused
    assert send([good], Origin="http://outside.invalid") == 403

    written = lambda: db_log.read_text().count("SELECT count_failures(")
    before = written()
    with ThreadPoolExecutor(100) as phones:
        assert set(phones.map(lambda n: send([good, f"photo_failed quests {build}"][n % 2:n % 2 + 1]), range(400))) == {200}
    writes = written() - before
    assert query("SELECT string_agg(kind || ' ' || screen || ' ' || browser || ' ' || version || ' ' || times, ',' ORDER BY kind) FROM screen_failures") \
        == f"camera_denied quests iPhone Safari {build} 200,photo_failed quests iPhone Safari {build} 200"
    assert 0 < writes <= 25, writes
    # Builds a request makes up share one line.
    assert send([f"script_failed quests 2020-01-01T00:{n:02}" for n in range(20)]) == 200
    assert query("SELECT string_agg(version || ' ' || times, ',') FROM screen_failures WHERE kind = 'script_failed'") == "other 20"
    query("DELETE FROM screen_failures WHERE kind = 'script_failed'")

    # A day keeps 500 different lines and goes on counting those. After 30 days they are gone.
    fill = """SELECT count_failures(jsonb_agg(jsonb_build_object('kind', 'script_failed', 'screen', '', 'browser', 'x', 'version', n, 'times', 1)))
              FROM generate_series({}, {}) n"""
    query(fill.format(1, 498))
    query(fill.format(498, 600))
    assert query("SELECT count(*), max(times) FILTER (WHERE version = '498') FROM screen_failures") == "500|2"
    query("UPDATE screen_failures SET day = day - 31 WHERE browser = 'x' AND version = '1'; UPDATE screen_failures SET day = day - 30 WHERE version = '2'")
    query("SELECT remove_expired_sessions(0)")
    assert query("SELECT count(*) FROM screen_failures") == "499"
    query("DELETE FROM screen_failures WHERE browser = 'x'")

    page = lambda cookie: request("GET", "/admin/failures", Cookie=cookie)
    held = query("SELECT count(*) FROM account_roles WHERE account_id = md5('player')::uuid AND role = 'place_admin'")
    query("INSERT INTO account_roles VALUES (md5('player')::uuid, 'place_admin') ON CONFLICT DO NOTHING")
    status, _, html = page(operator_cookie)
    assert status == 200 and "카메라 권한 꺼짐" in html and "iPhone Safari" in html and ">200<" in html
    query("DELETE FROM account_roles WHERE account_id = md5('player')::uuid AND role = 'place_admin'")
    assert page(operator_cookie)[0] == 404 and page("")[0] == 307  # No role; no operator sign-in goes to /admin/login
    if held == "1":
        query("INSERT INTO account_roles VALUES (md5('player')::uuid, 'place_admin')")
    print(f"휴대폰 400대가 함께 보낸 오류를 DB에 {writes}번 나누어 저장했습니다. 종류·화면·브라우저·앱 판본·시각만 남고 30일 뒤 지워졌습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
